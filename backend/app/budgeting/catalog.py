"""Owner-scoped group and category operations."""

from fastapi import HTTPException
from sqlalchemy import delete, exists, func, select, update
from sqlalchemy.exc import IntegrityError

from app.budgeting.models import Budget, Category, Group, Transaction


class Catalog:
    def __init__(self, db, user_id):
        self.db = db
        self.user_id = user_id

    def _owned(self, model):
        return select(model).where(model.user_id == self.user_id)

    def groups(self):
        """List groups in display order, including protected fallback groups."""
        return self.db.scalars(self._owned(Group).order_by(Group.position, Group.id)).all()

    def categories(self):
        """List assignable records and protected fallback categories."""
        return self.db.scalars(self._owned(Category).order_by(Category.position, Category.id)).all()

    def group(self, group_id, *, allow_system=False):
        """Resolve a group and protect fallback records from manual changes."""
        group = self.db.scalar(self._owned(Group).where(Group.id == group_id))
        if not group:
            raise HTTPException(404, "Gruppo non trovato")
        if group.system and not allow_system:
            raise HTTPException(409, "Il gruppo di sistema è protetto")
        return group

    def category(self, category_id, *, allow_system=False):
        """Resolve an owned category and the group that defines its kind."""
        item = self.db.scalar(self._owned(Category).where(Category.id == category_id))
        if not item:
            raise HTTPException(404, "Categoria non trovata")
        return item, self.group(item.group_id, allow_system=allow_system)

    def _persist(self, item):
        self.db.add(item)
        try:
            self.db.flush()
        except IntegrityError as exc:
            raise HTTPException(409, "Nome già utilizzato o gruppo non più disponibile.") from exc
        return item

    def _has_activity(self, ids):
        return any(
            self.db.scalar(
                select(exists().where(model.user_id == self.user_id, model.category_id.in_(ids)))
            )
            for model in (Transaction, Budget)
        )

    def _group_budgets(self, group_id):
        return self.db.scalar(
            select(func.count(Budget.id)).where(
                Budget.user_id == self.user_id, Budget.group_id == group_id
            )
        )

    def save_group(self, data, group_id=None):
        """Create or update a group without reversing existing economic activity."""
        group = self.group(group_id) if group_id is not None else Group(user_id=self.user_id)
        if group_id is not None and group.kind != data.kind:
            ids = select(Category.id).where(
                Category.user_id == self.user_id, Category.group_id == group_id
            )
            if self._group_budgets(group_id) or self._has_activity(ids):
                raise HTTPException(
                    409, "Non puoi cambiare il tipo di un gruppo con movimenti o budget."
                )
        group.name = data.name
        group.kind = data.kind
        if "color" in data.model_fields_set:
            group.color = data.color
        return self._persist(group)

    def save_category(self, data, category_id=None):
        """Rename or move a category, keeping its ID, movements and budgets."""
        group = self.group(data.group_id)
        if category_id is None:
            category = Category(user_id=self.user_id)
        else:
            category, source = self.category(category_id)
            if source.kind != group.kind and self._has_activity([category_id]):
                raise HTTPException(
                    409, "Con movimenti o budget puoi scegliere solo un gruppo dello stesso tipo."
                )
        if category.group_id != group.id:
            last = self.db.scalar(
                select(func.max(Category.position)).where(
                    Category.user_id == self.user_id, Category.group_id == group.id
                )
            )
            category.position = 0 if last is None else last + 1
        category.group_id = group.id
        category.name = data.name
        return self._persist(category)

    def _members(self, group_id):
        self.group(group_id)
        return self.db.scalars(self._owned(Category).where(Category.group_id == group_id)).all()

    def reorder(self, group_id, ids):
        """Apply one complete permutation of the current group."""
        members = {item.id: item for item in self._members(group_id)}
        if len(ids) != len(members) or set(ids) != members.keys():
            raise HTTPException(409, "Categorie non valide. Aggiorna la lista e riprova.")
        for position, category_id in enumerate(ids):
            members[category_id].position = position

    def preview_group(self, group_id):
        """Count categories and direct group targets before deletion."""
        return {
            "categories": len(self._members(group_id)),
            "budgets": self._group_budgets(group_id),
        }

    def remove_group(self, group_id):
        """Delete only an empty group, including any remaining group budgets."""
        group = self.group(group_id)
        if self._members(group_id):
            raise HTTPException(409, "Sposta o elimina prima le categorie del gruppo.")
        self.db.execute(
            delete(Budget).where(Budget.user_id == self.user_id, Budget.group_id == group_id)
        )
        self.db.delete(group)

    def preview_category(self, category_id):
        """Count records affected by a category deletion."""
        self.category(category_id)
        return {
            model.__tablename__: self.db.scalar(
                select(func.count(model.id)).where(
                    model.user_id == self.user_id, model.category_id == category_id
                )
            )
            for model in (Transaction, Budget)
        }

    def _fallback(self, kind):
        group = self.db.scalar(self._owned(Group).where(Group.system.is_(True), Group.kind == kind))
        if group:
            return self.db.scalar(self._owned(Category).where(Category.group_id == group.id))
        label = "entrate" if kind == "income" else "uscite"
        title = "Non classificate · " + label
        used = set(self.db.scalars(select(Group.name_key).where(Group.user_id == self.user_id)))
        name = title
        number = 1
        while name.casefold() in used:
            number += 1
            name = f"{title} ({number})"
        group = self._persist(Group(user_id=self.user_id, name=name, kind=kind, system=True))
        return self._persist(
            Category(user_id=self.user_id, name="Senza categoria", group_id=group.id)
        )

    def remove_category(self, category_id, data):
        """Apply the explicit deletion policy atomically, preserving movement signs."""
        category, group = self.category(category_id)
        owned = (Transaction.user_id == self.user_id, Transaction.category_id == category_id)
        if data.action == "delete":
            self.db.execute(delete(Transaction).where(*owned))
        else:
            if data.action == "unknown":
                target = self._fallback(group.kind)
            else:
                target, destination = self.category(data.target_id)
                if target.id == category.id or destination.kind != group.kind:
                    raise HTTPException(409, "Scegli un’altra categoria dello stesso tipo")
            self.db.execute(update(Transaction).where(*owned).values(category_id=target.id))
        self.db.execute(
            delete(Budget).where(Budget.user_id == self.user_id, Budget.category_id == category_id)
        )
        self.db.delete(category)

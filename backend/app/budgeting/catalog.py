"""Owner-scoped group and category operations."""

from hashlib import sha256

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
        """Resolve an owned category and its optional group."""
        item = self.db.scalar(self._owned(Category).where(Category.id == category_id))
        if not item:
            raise HTTPException(404, "Categoria non trovata")
        group = self.group(item.group_id, allow_system=allow_system) if item.group_id else None
        return item, group

    def _persist(self, item):
        name = item.name
        self.db.add(item)
        try:
            self.db.flush()
        except IntegrityError as exc:
            raise HTTPException(
                409, f"Nome “{name}” già utilizzato o gruppo non più disponibile."
            ) from exc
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
                    409,
                    f"Non puoi cambiare il tipo del gruppo “{group.name}” con movimenti o budget.",
                )
        group.name = data.name
        group.kind = data.kind
        if "color" in data.model_fields_set:
            group.color = data.color
        return self._persist(group)

    def save_category(self, data, category_id=None):
        """Rename or move a category, keeping its ID, movements and budgets."""
        group = self.group(data.group_id) if data.group_id else None
        if category_id is None:
            category = Category(user_id=self.user_id)
        else:
            category, source = self.category(category_id)
            before = source.kind if source else category.kind
            after = group.kind if group else data.kind
            if before != after and self._has_activity([category_id]):
                raise HTTPException(
                    409, f"Non puoi cambiare il tipo di “{category.name}” con movimenti o budget."
                )
        if category_id is None or category.group_id != data.group_id:
            category.position = self._next_position(data.group_id)
        category.group_id = data.group_id
        category.kind = data.kind
        category.name = data.name
        return self._persist(category)

    def _next_position(self, group_id):
        last = self.db.scalar(
            select(func.max(Category.position)).where(
                Category.user_id == self.user_id, Category.group_id == group_id
            )
        )
        return 0 if last is None else last + 1

    def _members(self, group_id):
        self.group(group_id)
        return self.db.scalars(
            self._owned(Category)
            .where(Category.group_id == group_id)
            .order_by(Category.position, Category.id)
        ).all()

    def reorder(self, group_id, ids):
        """Apply one complete permutation of the current group."""
        members = {item.id: item for item in self._members(group_id)}
        if len(ids) != len(members) or set(ids) != members.keys():
            raise HTTPException(409, "Categorie non valide. Aggiorna la lista e riprova.")
        for position, category_id in enumerate(ids):
            members[category_id].position = position

    def preview_group(self, group_id):
        """Describe the exact records affected by the group removal."""
        group = self.group(group_id)
        members = self._members(group_id)
        return self._preview(group.name, group.kind, members, group_id)

    def preview_category(self, category_id):
        """Describe the exact records affected by a category deletion."""
        category, group = self.category(category_id)
        name = f"{group.name}/{category.name}" if group else category.name
        return self._preview(name, group.kind if group else category.kind, [category])

    def _preview(self, name, kind, members, group_id=None):
        items = [{"id": c.id, "name": c.name} for c in members]
        ids = [c.id for c in members]
        revision = sha256(repr((group_id, name, kind, items)).encode())
        counts = {"transactions": 0, "category_budgets": 0, "budgets": 0}
        for model in (Transaction, Budget):
            target = model.category_id.in_(ids)
            if model is Budget and group_id is not None:
                target = target | (Budget.group_id == group_id)
            records = select(model.__table__).where(model.user_id == self.user_id, target)
            for record in self.db.execute(records.order_by(model.id)):
                key = model.__tablename__
                if model is Budget and group_id is not None and record.category_id:
                    key = "category_budgets"
                counts[key] += 1
                revision.update(repr((key, tuple(record))).encode())
        return {
            **counts,
            "name": name,
            "kind": kind,
            "members": items,
            "categories": len(items),
            "revision": revision.hexdigest(),
        }

    def _check_revision(self, model, item_id, revision):
        # Acquire the SQLite write lock before rechecking the preview.
        self.db.execute(
            update(model)
            .where(model.user_id == self.user_id, model.id == item_id)
            .values(position=model.position)
        )
        preview = self.preview_group(item_id) if model is Group else self.preview_category(item_id)
        if revision != preview["revision"]:
            raise HTTPException(
                409,
                f"I dati di “{preview['name']}” sono cambiati. Riapri la conferma di eliminazione.",
            )

    def _relocate(self, group, members, data):
        if data.action == "transfer" and set(data.destinations) != {c.id for c in members}:
            raise HTTPException(
                422, f"Scegli una destinazione per ogni categoria di “{group.name}”."
            )
        destinations = {}
        for group_id in set(data.destinations.values()):
            destination = self.group(group_id)
            if destination.id == group.id or destination.kind != group.kind:
                raise HTTPException(
                    409, f"“{destination.name}” non è una destinazione valida per “{group.name}”."
                )
            destinations[group_id] = destination
        positions = {}
        for category in members:
            target_id = data.destinations.get(category.id)
            if target_id not in positions:
                positions[target_id] = self._next_position(target_id)
            conflict = self.db.scalar(
                self._owned(Category).where(
                    Category.group_id == target_id, Category.name_key == category.name_key
                )
            )
            if conflict:
                where = (
                    f"nel gruppo “{destinations[target_id].name}”"
                    if target_id
                    else "tra le categorie senza gruppo"
                )
                raise HTTPException(
                    409,
                    f"“{category.name}” esiste già {where}. Rinomina una delle due categorie prima di procedere.",
                )
            category.group_id = target_id
            category.kind = None if target_id else group.kind
            category.position = positions[target_id]
            positions[target_id] += 1
        self.db.flush()

    def remove_group(self, group_id, data):
        """Execute a confirmed, current plan atomically for one owner's group."""
        if data is None:
            group = self.group(group_id)
            raise HTTPException(409, f"Conferma l’eliminazione del gruppo “{group.name}”.")
        self._check_revision(Group, group_id, data.revision)
        group = self.group(group_id)
        members = self._members(group_id)
        if data.action == "delete":
            self._delete_categories([c.id for c in members], group.kind, data.movements)
        else:
            self._relocate(group, members, data)
        self.db.execute(
            delete(Budget).where(Budget.user_id == self.user_id, Budget.group_id == group_id)
        )
        self.db.delete(group)

    def fallback(self, kind):
        """Find or create the owner's protected category for this movement kind."""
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
        self._check_revision(Category, category_id, data.revision)
        category, group = self.category(category_id)
        kind = group.kind if group else category.kind
        target_id = None
        if data.action == "reassign":
            target, destination = self.category(data.target_id)
            target_kind = destination.kind if destination else target.kind
            if target.id == category.id or target_kind != kind:
                raise HTTPException(
                    409, f"Scegli un’altra categoria dello stesso tipo di “{category.name}”."
                )
            target_id = target.id
        self._delete_categories([category.id], kind, data.action, target_id)

    def _delete_categories(self, ids, kind, action, target_id=None):
        if not ids:
            return
        owned = (Transaction.user_id == self.user_id, Transaction.category_id.in_(ids))
        if action == "delete":
            self.db.execute(delete(Transaction).where(*owned))
        elif self.db.scalar(select(exists().where(*owned))):
            if action == "unknown":
                target_id = self.fallback(kind).id
            self.db.execute(update(Transaction).where(*owned).values(category_id=target_id))
        self.db.execute(
            delete(Budget).where(Budget.user_id == self.user_id, Budget.category_id.in_(ids))
        )
        self.db.execute(
            delete(Category).where(Category.user_id == self.user_id, Category.id.in_(ids))
        )

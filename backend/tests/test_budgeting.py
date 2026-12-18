"""Exercise financial invariants and account boundaries through HTTP."""

import pytest
from app.auth.models import User
from app.auth.service import passwords
from app.core.database import Base, get_db
from app.main import app
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker


@pytest.fixture
def client(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'test.db'}", connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory.begin() as db:
        db.add_all(
            [
                User(
                    username="alice",
                    password_hash=passwords.hash("testing-password"),
                    initialized=True,
                ),
                User(
                    username="bob",
                    password_hash=passwords.hash("testing-password"),
                    initialized=True,
                ),
            ]
        )

    def database():
        with factory() as db:
            try:
                yield db
                db.commit()
            except Exception:
                db.rollback()
                raise

    app.dependency_overrides[get_db] = database
    with TestClient(app, headers={"origin": "http://localhost:3000"}) as client:
        yield client
    app.dependency_overrides.clear()
    engine.dispose()


def login(client, username="alice"):
    response = client.post(
        "/api/auth/login", json={"username": username, "password": "testing-password"}
    )
    assert response.status_code == 200
    client.headers["x-csrf-token"] = response.json()["csrf"]


def test_new_account_defaults_once(client):
    from sqlalchemy import select

    generator = app.dependency_overrides[get_db]()
    db = next(generator)
    db.scalar(select(User).where(User.username == "alice")).initialized = False
    db.commit()
    generator.close()
    response = client.post(
        "/api/auth/login", json={"username": "alice", "password": "testing-password"}
    )
    year = response.json()["example_year"]
    client.headers["x-csrf-token"] = response.json()["csrf"]
    cats = client.get("/api/categories").json()
    groups = client.get("/api/groups").json()
    assert [(g["name"], g["kind"]) for g in groups] == [
        ("Necessità", "expense"),
        ("Extra", "expense"),
        ("Entrate", "income"),
    ]
    assert len(cats) == 23
    assert {g["name"]: [c["name"] for c in cats if c["group_id"] == g["id"]] for g in groups} == {
        "Necessità": [
            "🏠 Casa",
            "🍲 Cibo/Spesa",
            "🚑 Sanità",
            "🏋️ Palestra e affini",
            "📱 Telefono",
            "🚌 Trasporti",
            "👕 Vestiti",
            "🧮 Tasse",
        ],
        "Extra": [
            "🎫 Abbonamenti",
            "🍔 Cibo fuori",
            "🎬 Intrattenimento",
            "🎁 Regali",
            "✈️ Viaggi/Vacanze",
            "📚 Cultura",
            "💅 Cura personale",
            "☀️ Altro extra",
            "🍹 Bere",
            "🪙 Acquisto Investimenti",
        ],
        "Entrate": [
            "💸 Stipendio",
            "🪙 Altre entrate",
            "🔄 Rimborso",
            "🏦 Interessi",
            "💎 Vendita Investimenti",
        ],
    }
    rows = client.get(f"/api/transactions?start={year}-01-01&end={year}-03-31").json()
    assert len(rows) == 10
    assert {r["date"][5:7] for r in rows} == {"01", "02", "03"}
    assert all(r["description"].startswith("[Esempio]") for r in rows)
    assert (
        client.post("/api/transactions/bulk-delete", json={"ids": [r["id"] for r in rows]}).json()[
            "deleted"
        ]
        == 10
    )
    necessities, extra, _ = groups
    assert (
        client.put(
            f"/api/groups/{necessities['id']}", json={"name": "Essenziali", "kind": "expense"}
        ).status_code
        == 200
    )
    assert dissolve(client, extra["id"], "delete", movements="unknown").status_code == 200

    home = next(c for c in cats if c["name"] == "🏠 Casa")
    assert (
        client.put(
            f"/api/categories/{home['id']}",
            json={"name": "🏠 Affitto", "group_id": necessities["id"]},
        ).status_code
        == 200
    )
    phone = next(c for c in cats if c["name"] == "📱 Telefono")
    url = f"/api/categories/{phone['id']}"
    preview = client.get(url + "/deletion").json()
    assert (
        client.request(
            "DELETE",
            url,
            json={"action": "unknown", "confirmed": True, "revision": preview["revision"]},
        ).status_code
        == 200
    )

    login(client)
    assert client.get("/api/transactions").json() == []
    assert [g["name"] for g in client.get("/api/groups").json()] == ["Essenziali", "Entrate"]
    assert {c["id"]: c["name"] for c in client.get("/api/categories").json()} == {
        c["id"]: "🏠 Affitto" if c["id"] == home["id"] else c["name"]
        for c in cats
        if c["group_id"] != extra["id"] and c["id"] != phone["id"]
    }

    login(client, "bob")
    assert client.get("/api/groups").json() == []
    assert client.get("/api/categories").json() == []


def test_excel_import_atomic_categories_and_alerts(client):
    login(client, "bob")
    foreign = category(client)
    login(client)
    sport = category(client, "Sport")
    client.put("/api/budgets", json=dict(category_id=sport, month="2026-12", amount_cents=150))
    url = "/api/transactions/import"
    first = dict(
        row=2,
        description="Yoga",
        date="2026-12-01",
        amount_cents=100,
        kind="expense",
        category_id=sport,
    )
    second = dict(first, row=1003, description="Nuoto", category_id=None)
    for invalid in [
        dict(second, description=" "),
        dict(second, category_id=foreign),
        dict(second, kind="income"),
    ]:
        result = client.post(url, json=dict(rows=[first, invalid], missing=sport))
        assert result.status_code == 422
        assert report(client)["expense"] == 0
    assert client.post(url, json=dict(rows=[second])).status_code == 422
    missing_date = {key: value for key, value in first.items() if key != "date"}
    assert client.post(url, json=dict(rows=[missing_date])).status_code == 422
    assert client.post(url, json=dict(rows=[first] * 1001)).status_code == 422
    assert report(client)["expense"] == 0
    result = client.post(url, json=dict(rows=[first, second], missing=sport)).json()
    assert result["count"] == 2
    assert [b["difference_cents"] for b in result["alerts"]] == [-50]
    income = dict(second, row=4, kind="income", description="Premio")
    result = client.post(url, json=dict(rows=[second, income], missing="unknown")).json()
    assert result["alerts"] == []
    data = report(client)
    assert (data["expense"], data["income"]) == (300, 100)


def test_bulk_delete_atomic_and_owned(client):
    login(client)
    cid = category(client)
    first = movement(client, cid).json()["id"]
    second = movement(client, cid).json()["id"]
    login(client, "bob")
    foreign = movement(client, category(client)).json()["id"]
    login(client)
    assert (
        client.post("/api/transactions/bulk-delete", json={"ids": [first, foreign]}).status_code
        == 404
    )
    assert report(client)["expense"] == 24690
    assert client.post("/api/transactions/bulk-delete", json={"ids": []}).status_code == 422
    assert (
        client.post("/api/transactions/bulk-delete", json={"ids": [first, second, first]}).json()[
            "deleted"
        ]
        == 2
    )
    assert report(client)["expense"] == 0


def group(client, name="Casa", kind="expense", color=None):
    response = client.post("/api/groups", json=dict(name=name, kind=kind, color=color))
    assert response.status_code == 200, response.text
    return response.json()["id"]


def category(client, name="Casa", group_id=None, kind="expense"):
    group_id = group_id or group(client, name, kind)
    response = client.post("/api/categories", json=dict(name=name, group_id=group_id))
    assert response.status_code == 200, response.text
    return response.json()["id"]


def dissolve(client, group_id, action="ungroup", **options):
    url = f"/api/groups/{group_id}"
    preview = client.get(url + "/deletion").json()
    body = dict(action=action, confirmed=True, revision=preview["revision"])
    return client.request("DELETE", url, json={**body, **options})


def movement(client, category_id, amount=12345):
    return client.post(
        "/api/transactions",
        json={
            "category_id": category_id,
            "description": "Esempio",
            "amount_cents": amount,
            "date": "2026-12-10",
        },
    )


def report(client):
    return client.get("/api/report?start=2026-12-01&end=2026-12-31").json()


def test_group_names_colors_and_protected_history(client):
    login(client)
    for name in [" ", "Casa🏠", "🚗", "🎉 Abc", "a/b", "🇮🇹", "1️⃣"]:
        assert client.post("/api/groups", json=dict(name=name, kind="expense")).status_code == 422
    assert client.post("/api/groups", json=dict(name="Casa")).status_code == 422
    assert (
        client.post("/api/groups", json=dict(name="Casa", kind="income", color="green")).status_code
        == 422
    )
    home = group(client, color="#aabbcc")
    assert client.post("/api/groups", json=dict(name=" CASA ", kind="income")).status_code == 409
    url = f"/api/groups/{home}"
    rent = category(client, "Affitto", home)
    assert (
        client.post("/api/categories", json=dict(group_id=home, name="affitto")).status_code == 409
    )
    change = dict(name="Abitazione", kind="income")
    assert client.put(url, json=change).json()["color"] == "#aabbcc"
    movement(client, rent)
    assert client.put(url, json={**change, "kind": "expense"}).status_code == 409
    assert client.put(url, json={**change, "color": None}).json()["color"] is None
    assert report(client)["income"] == 12345
    assert client.delete(url).status_code == 409


def test_overview_compares_adjacent_dates_with_identical_filters(client):
    login(client, "bob")
    foreign = category(client)
    assert movement(client, foreign).status_code == 200
    login(client)
    assert client.get("/api/overview").json()["period"] is None
    home = group(client)
    rent = category(client, "Affitto", home)
    salary = category(client, "Stipendio", kind="income")
    for day, cat, amount, recurring in [
        ("2026-10-31", rent, 20, True),
        ("2026-11-01", rent, 30000, True),
        ("2026-11-30", rent, 15000, False),
        ("2026-12-02", rent, 45000, True),
        ("2026-12-05", salary, 120000, True),
    ]:
        response = client.post(
            "/api/transactions",
            json={
                "category_id": cat,
                "description": "Prova",
                "amount_cents": amount,
                "date": day,
                "recurring": recurring,
            },
        )
        assert response.status_code == 200, response.text

    url = "/api/overview?start=2026-12-01&end=2026-12-30"
    result = client.get(url).json()
    assert result["breakdown"] == [{"id": salary, "amount": 120000}, {"id": rent, "amount": 45000}]
    assert result["current"]["balance"] == 75000
    assert result["current"]["savings_rate"] == 62.5
    assert result["current"]["daily_expense"] == 1500
    assert result["current"]["monthly_expense"] == 46500
    assert result["previous_period"] == {"start": "2026-11-01", "end": "2026-11-30"}
    assert result["previous"]["expense"] == 45000
    assert len(result["series"]) == 30
    assert result["series"][1]["balance"] == -45000

    result = client.get(
        f"{url}&kind=expense&recurring=true&group_ids={home}&category_ids={rent}"
    ).json()
    assert result["current"]["income"] == 0
    assert result["current"]["savings_rate"] is None
    assert result["previous"]["expense"] == 30000
    assert result["breakdown"] == [{"id": rent, "amount": 45000}]
    assert len(result["movements"]) == 1
    filtered_list = client.get(
        f"/api/transactions?kind=expense&recurring=true&group_ids={home}&category_ids={rent}"
    ).json()
    assert [row["date"] for row in filtered_list] == ["2026-12-02", "2026-11-01", "2026-10-31"]
    assert client.get("/api/transactions/bounds").json() == {
        "start": "2026-10-31",
        "end": "2026-12-05",
    }
    aligned = client.get(f"{url}&comparison_start=2026-11-17").json()
    assert aligned["previous_period"] == {"start": "2026-11-17", "end": "2026-11-30"}
    assert aligned["previous"]["expense"] == 15000
    assert client.get(f"{url}&comparison_start=2026-12-01").status_code == 422
    assert client.get("/api/overview").json()["period"] == {
        "start": "2026-10-31",
        "end": "2026-12-05",
    }
    assert client.get("/api/overview?start=2026-12-01").status_code == 422
    assert client.get("/api/overview?start=2026-12-02&end=2026-12-01").status_code == 422


def test_paginated_movements_and_totals_use_the_full_owner_filter(client):
    login(client, "bob")
    assert movement(client, category(client)).status_code == 200
    login(client)
    home = group(client)
    rent = category(client, "Affitto", home)
    income = category(client, "Premio", kind="income")
    rows = [
        dict(
            row=i + 2,
            category_id=rent,
            kind="expense",
            description=f"Movimento {i}",
            date="2026-12-01",
            amount_cents=100,
            recurring=True,
        )
        for i in range(52)
    ]
    rows.append(dict(rows[0], row=54, category_id=income, kind="income"))
    assert client.post("/api/transactions/import", json={"rows": rows}).status_code == 200

    filters = f"group_ids={home}&category_ids={rent}&recurring=true&kind=expense"
    full = client.get(f"/api/transactions?{filters}").json()
    assert len(full) == 52
    assert [r["description"] for r in full[:2]] == ["Movimento 51", "Movimento 50"]
    first = client.get(f"/api/transactions/page?{filters}").json()
    second = client.get(f"/api/transactions/page?page=2&{filters}").json()
    assert (first["page"], first["size"], first["total"]) == (1, 50, 52)
    assert first["items"] + second["items"] == full
    assert client.get(f"/api/transactions/page?page=3&{filters}").json() == second
    assert client.get("/api/transactions/page?size=101").status_code == 422
    assert client.get(f"/api/transactions/selection?{filters}").json() == [r["id"] for r in full]

    overview = client.get(f"/api/overview?{filters}").json()
    assert overview["current"]["expense"] == 5200
    assert overview["series"][0]["expense"] == 5200
    assert overview["breakdown"] == [{"id": rent, "amount": 5200}]
    assert overview["movements"] == full[:5]
    assert report(client)["months"] == [{"month": "2026-12", "expense": 5200, "income": 100}]


def test_authentication_csrf_logout_and_theme(client):
    assert client.get("/api/categories").status_code == 401
    login(client)
    csrf = client.headers.pop("x-csrf-token")
    assert client.post("/api/groups", json={"name": "Casa", "kind": "expense"}).status_code == 403
    client.headers["x-csrf-token"] = csrf
    assert client.patch("/api/auth/appearance", json={"theme": "dark"}).status_code == 200
    assert client.get("/api/auth/me").json()["theme"] == "dark"
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_budgets_missing_zero_and_no_double_counting(client):
    login(client)
    root = group(client)
    child = category(client, "Affitto", root)
    assert movement(client, child).status_code == 200
    assert report(client)["expense"] == 12345
    assert report(client)["budgets"] == []
    for key, cid, amount in [("group_id", root, 20000), ("category_id", child, 0)]:
        assert (
            client.put(
                "/api/budgets",
                json={key: cid, "month": "2026-12", "amount_cents": amount},
            ).status_code
            == 200
        )
    result = report(client)
    assert result["groups"][0]["amount"] == 12345
    assert [b["actual_cents"] for b in result["budgets"]] == [12345, 12345]
    assert result["budgets"][1]["budget_cents"] == 0
    client.delete(f"/api/budgets/{result['budgets'][1]['id']}")
    assert len(report(client)["budgets"]) == 1


@pytest.mark.parametrize("action", ["unknown", "reassign", "delete"])
def test_category_deletion_policies(client, action):
    login(client)
    root = group(client)
    child = category(client, "Affitto", root)
    target = category(client, "Altro")
    movement(client, child)
    client.put(
        "/api/budgets",
        json={"category_id": child, "month": "2026-12", "amount_cents": 500},
    )
    assert client.delete(f"/api/groups/{root}").status_code == 409
    assert (
        client.request(
            "DELETE",
            f"/api/categories/{child}",
            json={
                "action": action,
                "target_id": target,
                "confirmed": True,
                "revision": client.get(f"/api/categories/{child}/deletion").json()["revision"],
            },
        ).status_code
        == 200
    )
    result = report(client)
    assert result["budgets"] == []
    assert result["expense"] == (0 if action == "delete" else 12345)
    if action == "unknown":
        fallback = next(g for g in client.get("/api/groups").json() if g["system"])
        assert result["groups"][0]["id"] == fallback["id"]
        row = client.get("/api/transactions").json()[0]
        assert movement(client, row["category_id"]).status_code == 409
        assert client.put(f"/api/transactions/{row['id']}", json=row).status_code == 200
        assert client.delete(f"/api/groups/{fallback['id']}").status_code == 409


def test_owner_isolation_move_and_rename(client):
    login(client)
    root = group(client)
    other = group(client, "Vacanze")
    income = group(client, "Salario", "income")
    child = category(client, "Affitto", root)
    duplicate = category(client, "Affitto", other)
    assert (
        client.post(
            "/api/categories", json=dict(name="A", group_id=root, kind="income")
        ).status_code
        == 422
    )
    assert client.post("/api/categories", json=dict(name="A")).status_code == 422
    movement(client, child)
    movement(client, duplicate, 99)
    path = f"/api/categories/{child}"
    assert client.put(path, json=dict(name="Affitto", group_id=other)).status_code == 409
    assert client.put(path, json=dict(name="Canone", group_id=income)).status_code == 409
    assert client.put(path, json=dict(name="Canone", group_id=other)).json()["id"] == child
    assert client.get(f"/api/transactions?group_ids={root}").json() == []
    assert client.get(f"/api/overview?group_ids={other}").json()["current"]["expense"] == 12444
    assert client.get(f"/api/overview?category_ids={child}").json()["current"]["expense"] == 12345
    assert dissolve(client, root).status_code == 200
    login(client, "bob")
    assert client.get("/api/categories").json() == []
    assert client.get("/api/groups").json() == []
    assert movement(client, child).status_code == 404
    assert client.get(path + "/deletion").status_code == 404
    assert client.get(f"/api/groups/{other}/deletion").status_code == 404
    assert client.post("/api/categories", json=dict(name="A", group_id=other)).status_code == 404
    assert client.delete(f"/api/groups/{other}").status_code == 404


def test_budget_ownership_after_move(client):
    login(client)
    first = group(client)
    second = group(client, "Viaggi")
    income = group(client, "Lavoro", "income")
    cat = category(client, "Auto", first)
    period = dict(month="2026-12", amount_cents=0)
    for scope in [dict(group_id=first), dict(group_id=second), dict(category_id=cat)]:
        assert client.put("/api/budgets", json={**period, **scope}).status_code == 200
    assert (
        client.put(
            "/api/budgets", json={**period, "category_id": cat, "group_id": first}
        ).status_code
        == 422
    )
    assert (
        client.put(f"/api/groups/{first}", json=dict(name="Casa", kind="income")).status_code == 409
    )
    assert (
        client.put(f"/api/categories/{cat}", json=dict(name="Auto", group_id=income)).status_code
        == 409
    )
    movement(client, cat)
    assert (
        client.put(f"/api/categories/{cat}", json=dict(name="Auto", group_id=second)).status_code
        == 200
    )
    assert [b["actual_cents"] for b in report(client)["budgets"]] == [0, 12345, 12345]
    preview = client.get(f"/api/groups/{first}/deletion").json()
    assert preview["categories"] == 0 and preview["budgets"] == 1
    assert dissolve(client, first).status_code == 200
    assert len(report(client)["budgets"]) == 2


def test_invalid_amount_range_and_rate_limit(client):
    login(client)
    root = category(client)
    assert movement(client, root, 1.5).status_code == 422
    assert movement(client, root, -1).status_code == 422
    assert client.get("/api/report?start=2026-12-31&end=2026-12-01").status_code == 422
    for _ in range(10):
        assert (
            client.post(
                "/api/auth/login", json={"username": "alice", "password": "wrong"}
            ).status_code
            == 401
        )
    assert (
        client.post("/api/auth/login", json={"username": "alice", "password": "wrong"}).status_code
        == 429
    )


def test_overlapping_budgets_and_alerts(client):
    login(client)
    home = group(client)
    rent = category(client, "Affitto", home)
    period = dict(
        group_id=home, name=" Casa ", start="2026-11-30", end="2026-12-10", amount_cents=500
    )
    url = "/api/budgets"
    target = client.put(url, json=period).json()["id"]
    assert client.put(url, json={**period, "name": "Inverno"}).json()["id"] == target
    for invalid in [{"month": "2026-12"}, {"start": "2026-12-11"}, {"end": None}]:
        assert client.put(url, json={**period, **invalid}).status_code == 422
    client.put(url, json=dict(category_id=rent, month="2026-12", amount_cents=0))
    previous = dict(category_id=rent, date="2026-11-30", description="Casa", amount_cents=500)
    assert client.post("/api/transactions", json=previous).json()["alerts"] == []
    result = movement(client, rent, 20).json()
    assert [b["difference_cents"] for b in result["alerts"]] == [-20, -20]
    assert result["alerts"][0]["name"] == "Inverno"
    assert movement(client, category(client, "Auto")).json()["alerts"] == []
    partial = client.get("/api/report?start=2026-12-01&end=2026-12-01").json()
    assert [b["actual_cents"] for b in partial["budgets"]] == [520, 20]
    assert (
        client.put(
            f"/api/transactions/{result['id']}", json={**previous, "date": "2026-11-29"}
        ).json()["alerts"]
        == []
    )
    login(client, "bob")
    assert report(client)["budgets"] == []
    assert client.put(url, json=period).status_code == 404
    assert client.delete(f"{url}/{target}").status_code == 404


def test_reorder_only_complete_owned_groups(client):
    login(client)
    home = group(client)
    a = category(client, "A", home)
    b = category(client, "B", home)
    other = category(client, "Auto")
    url = f"/api/groups/{home}/order"
    assert client.put(url, json={"ids": [b, a]}).status_code == 200
    for ids in [[a, a], [a, other], [a, b, b]]:
        assert client.put(url, json={"ids": ids}).status_code == 409
    rows = client.get("/api/categories").json()
    assert [row["id"] for row in rows if row["group_id"] == home] == [b, a]
    login(client, "bob")
    assert client.put(url, json={"ids": [a, b]}).status_code == 404


def test_standalone_categories_keep_sign_filters_and_independent_budgets(client):
    login(client)
    expense = category(client, "Auto")
    payload = dict(name="Premio", kind="income")
    standalone = client.post("/api/categories", json=payload).json()
    assert standalone["group_id"] is None
    cid = standalone["id"]
    assert client.post("/api/categories", json=payload).status_code == 409
    for target in [expense, cid]:
        client.put("/api/budgets", json=dict(category_id=target, month="2026-12", amount_cents=0))
    movement(client, expense, 70)
    result = movement(client, cid, 170).json()
    assert [b["category_id"] for b in result["alerts"]] == [cid]
    assert report(client)["balance"] == 100
    assert report(client)["ungrouped"][0]["amount"] == 170
    assert client.get("/api/overview?kind=income").json()["current"]["income"] == 170
    assert len(client.get(f"/api/transactions?category_ids={cid}").json()) == 1
    assert (
        client.put(f"/api/categories/{cid}", json=dict(name="Premio", kind="expense")).status_code
        == 409
    )
    salary = group(client, "Lavoro", "income")
    assert (
        client.put(f"/api/categories/{cid}", json=dict(name="Premio", group_id=salary)).status_code
        == 200
    )
    assert client.put(f"/api/categories/{cid}", json=payload).status_code == 200
    assert report(client)["income"] == 170
    login(client, "bob")
    assert client.post("/api/categories", json=payload).status_code == 200
    assert client.get(f"/api/transactions?category_ids={cid}").json() == []


@pytest.mark.parametrize("action", ["transfer", "ungroup", "unknown", "delete"])
def test_group_removal_policies(client, action):
    login(client)
    source = group(client, "Lavoro", "income")
    a, b = category(client, "Premio", source), category(client, "Paga", source)
    movement(client, a, 150)
    movement(client, b, 350)
    for scope in [dict(group_id=source), dict(category_id=a)]:
        client.put("/api/budgets", json={**scope, "month": "2026-12", "amount_cents": 0})
    preview = client.get(f"/api/groups/{source}/deletion").json()
    assert preview["transactions"] == 2 and preview["category_budgets"] == 1
    if action == "transfer":
        first, second = group(client, "Bonus", "income"), group(client, "Stipendio", "income")
        result = dissolve(client, source, action, destinations={a: first, b: second})
    elif action == "ungroup":
        result = dissolve(client, source)
    else:
        result = dissolve(client, source, "delete", movements=action)
    assert result.status_code == 200, result.text
    data = report(client)
    assert data["income"] == (0 if action == "delete" else 500)
    assert data["expense"] == 0
    assert len(data["budgets"]) == int(action in ("transfer", "ungroup"))
    assert not any(g["id"] == source for g in client.get("/api/groups").json())
    cats = client.get("/api/categories").json()
    if action == "transfer":
        assert {c["id"]: c["group_id"] for c in cats} == {a: first, b: second}
    elif action == "ungroup":
        assert all(c["group_id"] is None and c["kind"] == "income" for c in cats)
    elif action == "unknown":
        assert len(cats) == 1 and cats[0]["name"] == "Senza categoria"
    else:
        assert not cats


def test_category_deletion_requires_current_confirmation(client):
    login(client)
    cat = client.post("/api/categories", json=dict(name="Sport", kind="expense")).json()
    url = f"/api/categories/{cat['id']}"
    transaction = movement(client, cat["id"]).json()
    preview = client.get(url + "/deletion").json()
    payload = dict(action="delete", revision=preview["revision"])
    assert client.request("DELETE", url, json=payload).status_code == 422
    payload["confirmed"] = True
    transaction["amount_cents"] = 100
    assert client.put(f"/api/transactions/{transaction['id']}", json=transaction).status_code == 200
    assert client.request("DELETE", url, json=payload).status_code == 409
    assert report(client)["expense"] == 100
    payload["revision"] = client.get(url + "/deletion").json()["revision"]
    assert client.request("DELETE", url, json=payload).status_code == 200
    assert report(client)["expense"] == 0


def test_invalid_or_stale_group_deletion_is_atomic(client):
    login(client, "bob")
    foreign = group(client)
    login(client)
    source = group(client)
    a, b = category(client, "A", source), category(client, "B", source)
    other = group(client, "Altro")
    category(client, "B", other)
    wrong = group(client, "Lavoro", "income")
    url = f"/api/groups/{source}"
    revision = client.get(url + "/deletion").json()["revision"]
    movement(client, a)
    assert dissolve(client, source, revision=revision).status_code == 409
    assert dissolve(client, source, confirmed=False).status_code == 422
    assert dissolve(client, source, "delete").status_code == 422
    assert dissolve(client, source, "transfer", destinations={a: other}).status_code == 422
    for target, status in [(foreign, 404), (source, 409), (wrong, 409), (other, 409)]:
        response = dissolve(client, source, "transfer", destinations={a: other, b: target})
        assert response.status_code == status
    client.post("/api/categories", json=dict(name="b", kind="expense"))
    assert dissolve(client, source).status_code == 409
    assert client.get(url + "/deletion").json()["categories"] == 2
    assert report(client)["expense"] == 12345

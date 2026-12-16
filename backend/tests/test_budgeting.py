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
    assert len(cats) == 12
    assert {c["name"] for c in cats if c["parent_id"] is None} == {
        "Necessità",
        "Extra",
        "💼Stipendio",
        "💰Extra",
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
    login(client)
    assert client.get(f"/api/transactions?start={year}-01-01&end={year}-03-31").json() == []
    assert len(client.get("/api/categories").json()) == 12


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


def category(client, name="Casa", parent=None, kind="expense"):
    response = client.post(
        "/api/categories", json={"name": name, "kind": kind, "parent_id": parent}
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]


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


def test_authentication_csrf_logout_and_theme(client):
    assert client.get("/api/categories").status_code == 401
    login(client)
    csrf = client.headers.pop("x-csrf-token")
    assert (
        client.post("/api/categories", json={"name": "Casa", "kind": "expense"}).status_code == 403
    )
    client.headers["x-csrf-token"] = csrf
    assert client.patch("/api/auth/appearance", json={"theme": "dark"}).status_code == 200
    assert client.get("/api/auth/me").json()["theme"] == "dark"
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_budgets_missing_zero_and_no_double_counting(client):
    login(client)
    root = category(client)
    child = category(client, "Affitto", root)
    assert movement(client, child).status_code == 200
    assert report(client)["expense"] == 12345
    assert report(client)["budgets"] == []
    for cid, amount in [(root, 20000), (child, 0)]:
        assert (
            client.put(
                "/api/budgets",
                json={"category_id": cid, "month": "2026-12", "amount_cents": amount},
            ).status_code
            == 200
        )
    result = report(client)
    assert result["categories"][0]["amount"] == 12345
    assert [b["actual_cents"] for b in result["budgets"]] == [12345, 12345]
    assert result["budgets"][1]["budget_cents"] == 0
    client.delete(f"/api/budgets/{result['budgets'][1]['id']}")
    assert len(report(client)["budgets"]) == 1


@pytest.mark.parametrize("action", ["unknown", "reassign", "delete"])
def test_category_deletion_policies(client, action):
    login(client)
    root = category(client)
    child = category(client, "Affitto", root)
    target = category(client, "Altro")
    movement(client, child)
    client.put(
        "/api/budgets",
        json={"category_id": child, "month": "2026-12", "amount_cents": 500},
    )
    assert (
        client.request("DELETE", f"/api/categories/{root}", json={"action": "delete"}).status_code
        == 409
    )
    assert (
        client.request(
            "DELETE",
            f"/api/categories/{child}",
            json={"action": action, "target_id": target},
        ).status_code
        == 200
    )
    result = report(client)
    assert result["budgets"] == []
    assert result["expense"] == (0 if action == "delete" else 12345)
    if action == "unknown":
        assert any(c["name"] == "Unknown" for c in result["categories"])


def test_owner_isolation_tree_validation_and_rename(client):
    login(client)
    root = category(client)
    child = category(client, "Affitto", root)
    assert (
        client.post(
            "/api/categories",
            json={"name": "Terzo livello", "kind": "expense", "parent_id": child},
        ).status_code
        == 409
    )
    assert (
        client.post(
            "/api/categories",
            json={"name": "Tipo errato", "kind": "income", "parent_id": root},
        ).status_code
        == 409
    )
    movement(client, child)
    assert (
        client.put(
            f"/api/categories/{child}",
            json={"name": "Canone", "kind": "expense", "parent_id": root},
        ).json()["id"]
        == child
    )
    assert (
        client.put(
            f"/api/categories/{child}", json={"name": "Canone", "kind": "income"}
        ).status_code
        == 409
    )
    login(client, "bob")
    assert client.get("/api/categories").json() == []
    assert movement(client, child).status_code == 404
    assert client.get(f"/api/categories/{root}/deletion").status_code == 404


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

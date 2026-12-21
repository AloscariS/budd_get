from datetime import date, timedelta

from test_budgeting import client, login  # noqa: F401

SALE = "/api/investments/simulate"
PURCHASES = "/api/investments/purchases"


def test_sale(client):  # noqa: F811
    data = {
        "invested_cents": 100000,
        "purchase_date": (date.today() - timedelta(days=365)).isoformat(),
        "gross_gain_cents": 6000,
        "sale_fee_cents": 100,
        "tax_percent": "26",
        "annual_inflation": "5",
    }
    assert client.post(SALE, json=data).status_code == 401
    login(client)
    assert client.post(SALE, json=data).json() == {
        "net_gain_cents": 4366,
        "tax_cents": 1534,
        "inflation_adjustment_cents": 4997,
        "real_gain_cents": -631,
    }
    loss = client.post(SALE, json=data | {"gross_gain_cents": -2000}).json()
    assert loss["tax_cents"] == 0
    assert loss["real_gain_cents"] == -7097
    for changes in (
        {"annual_inflation": -100},
        {"tax_percent": 101},
        {"invested_cents": 0},
        {"purchase_date": (date.today() + timedelta(days=2)).isoformat()},
    ):
        assert client.post(SALE, json=data | changes).status_code == 422


def test_purchase_register_is_private(client):  # noqa: F811
    login(client)
    purchase = {
        "date": date.today().isoformat(),
        "amount_cents": 50000,
        "unit_price_cents": 8013,
        "fee_cents": 100,
    }
    assert client.post(PURCHASES, json=purchase | {"unit_price_cents": 0}).status_code == 422
    response = client.post(PURCHASES, json=purchase)
    assert response.status_code == 201
    saved = response.json()
    assert saved == {**purchase, "id": saved["id"], "shares": "6.239860"}
    assert client.get(PURCHASES).json() == [saved]
    login(client, "bob")
    assert client.get(PURCHASES).json() == []
    path = f"{PURCHASES}/{saved['id']}"
    updated = {
        "date": (date.today() - timedelta(days=1)).isoformat(),
        "amount_cents": 100,
        "unit_price_cents": 12800,
        "fee_cents": 50,
    }
    assert client.put(path, json=updated).status_code == 404
    assert client.delete(path).status_code == 404

    login(client)
    assert client.get(PURCHASES).json() == [saved]
    assert client.put(path, json=updated | {"unit_price_cents": 0}).status_code == 422
    response = client.put(path, json=updated)
    assert response.status_code == 200
    assert response.json() == {**updated, "id": saved["id"], "shares": "0.007813"}
    assert client.get(PURCHASES).json() == [response.json()]
    assert client.delete(path).status_code == 200
    assert client.get(PURCHASES).json() == []

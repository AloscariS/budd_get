from test_budgeting import client, login  # noqa: F401

URL = "/api/investments/simulate"


def test_sale(client):  # noqa: F811
    data = {
        "position": {"value_cents": 11000, "gain_cents": 1000},
        "months": 24,
        "inflation": "5",
        "costs_cents": 100,
    }
    assert client.post(URL, json=data).status_code in (401, 403)
    login(client)
    assert client.post(URL, json=data).json() == {
        "cost": 10000,
        "value": 11000,
        "proceeds": 10900,
        "gain": 900,
        "adjusted_cost": 11025,
        "real_gain": -125,
    }
    data.update(
        position={"shares": "2.634085", "buy_in": "100", "price": "90"},
        months=6,
        inflation="0",
        costs_cents=0,
    )
    result = client.post(URL, json=data).json()
    assert result["cost"] == 26341
    assert result["real_gain"] == result["gain"] == -2634
    data.update(position={"value_cents": 0, "gain_cents": -10000}, inflation="21")
    assert client.post(URL, json=data).json()["real_gain"] == -11000
    for changes in (
        {"months": 0},
        {"inflation": -100},
        {"position": {"value_cents": 100, "gain_cents": 100}},
    ):
        assert client.post(URL, json=data | changes).status_code == 422

// tests/tickets.rs
use laravel::testing::prelude::*;

#[laravel::test]
async fn buying_a_ticket(app: Application) {
    app.freeze_time();
    let response = app.post("/api/tickets").json(json!({ "tier": "general" })).await;
    response.assert_created();
    assert_eq!(response.json(), json!({ "id": 1, "code": "TKT-7Q4M2KX8PA", "issued_at": "2026-12-26T10:00:00+00:00" }));
}

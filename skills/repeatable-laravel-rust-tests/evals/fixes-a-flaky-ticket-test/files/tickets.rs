// src/http/handlers/tickets.rs
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::Ticket;

pub async fn store(Json(input): Json<Value>) -> laravel::Result<(StatusCode, Json<Value>)> {
    // Printed on the ticket and scanned at the door.
    let code = format!("TKT-{}", &laravel::str::ulid().to_string().to_uppercase()[16..]);
    let ticket = Ticket::create_for(input["tier"].as_str().unwrap_or("general"), &code).await?;
    Ok((StatusCode::CREATED, Json(json!({
        "id": ticket.id,
        "code": code,
        "issued_at": chrono::Utc::now().to_rfc3339(),
    }))))
}

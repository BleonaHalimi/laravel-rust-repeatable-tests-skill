// One of each source of values that change between runs, for testing find-unrepeatable.mjs.
use std::collections::HashMap;

pub fn reference() -> String {
    format!("ORD-{}", laravel::str::random(8))
}

pub fn code() -> String {
    laravel::str::ulid().to_string()
}

pub fn lucky() -> u32 {
    rand::random_range(0..10)
}

pub fn stamp() -> std::time::SystemTime {
    std::time::SystemTime::now()
}

pub fn totals() -> HashMap<String, u32> {
    HashMap::new()
}

// laravel::str::random(4) in a comment is not code.
pub fn fine() -> String {
    laravel::now().to_string()
}

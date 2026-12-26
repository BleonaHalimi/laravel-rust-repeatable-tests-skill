#[test]
fn waits() {
    std::thread::sleep(std::time::Duration::from_millis(1));
    unsafe { std::env::set_var("MODE", "test") };
}

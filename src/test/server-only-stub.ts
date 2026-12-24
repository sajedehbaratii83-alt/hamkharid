// Test-only stand-in for the "server-only" package. In the real app that package makes the build fail if a
// server module is imported from browser code. Under vitest (plain Node) there is no such boundary.
export {};

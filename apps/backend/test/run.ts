// Entry point so tests run under ts-node (CommonJS) — this emits the decorator
// metadata NestJS DI relies on. Running .ts directly via `node --test` would use
// Node's native type-stripping, which omits that metadata. Add new test files
// here.
import './slice.e2e.test';

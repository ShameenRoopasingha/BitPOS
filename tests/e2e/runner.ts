// Standalone E2E Test Runner and Assertion Engine
// Supports describe, it/test, lifecycle hooks, and rich expect() assertions.

export interface TestResult {
    name: string;
    passed: boolean;
    durationMs: number;
    error?: Error;
}

export interface SuiteResult {
    name: string;
    tests: TestResult[];
    passed: boolean;
    durationMs: number;
}

export interface RunnerSummary {
    totalSuites: number;
    passedSuites: number;
    failedSuites: number;
    totalTests: number;
    passedTests: number;
    failedTests: number;
    durationMs: number;
    suites: SuiteResult[];
}

type HookFn = () => void | Promise<void>;
type TestFn = () => void | Promise<void>;

interface TestCase {
    name: string;
    fn: TestFn;
}

interface TestSuite {
    name: string;
    tests: TestCase[];
    beforeAllHooks: HookFn[];
    afterAllHooks: HookFn[];
    beforeEachHooks: HookFn[];
    afterEachHooks: HookFn[];
}

const registeredSuites: TestSuite[] = [];
let currentSuite: TestSuite | null = null;

export function describe(name: string, fn: () => void): void {
    const suite: TestSuite = {
        name,
        tests: [],
        beforeAllHooks: [],
        afterAllHooks: [],
        beforeEachHooks: [],
        afterEachHooks: [],
    };

    const previousSuite = currentSuite;
    currentSuite = suite;
    registeredSuites.push(suite);

    try {
        fn();
    } finally {
        currentSuite = previousSuite;
    }
}

export function it(name: string, fn: TestFn): void {
    if (!currentSuite) {
        throw new Error(`Test "${name}" must be defined inside a describe block.`);
    }
    currentSuite.tests.push({ name, fn });
}

export const test = it;

export function beforeAll(fn: HookFn): void {
    if (!currentSuite) throw new Error('beforeAll must be called inside describe');
    currentSuite.beforeAllHooks.push(fn);
}

export function afterAll(fn: HookFn): void {
    if (!currentSuite) throw new Error('afterAll must be called inside describe');
    currentSuite.afterAllHooks.push(fn);
}

export function beforeEach(fn: HookFn): void {
    if (!currentSuite) throw new Error('beforeEach must be called inside describe');
    currentSuite.beforeEachHooks.push(fn);
}

export function afterEach(fn: HookFn): void {
    if (!currentSuite) throw new Error('afterEach must be called inside describe');
    currentSuite.afterEachHooks.push(fn);
}

// ---------------------------------------------------------------------
// Assertion Library (expect)
// ---------------------------------------------------------------------

class AssertionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AssertionError';
    }
}

function deepEqual(a: any, b: any): boolean {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if (typeof a !== typeof b) return false;

    if (a instanceof Date && b instanceof Date) {
        return a.getTime() === b.getTime();
    }

    if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if (!deepEqual(a[i], b[i])) return false;
        }
        return true;
    }

    if (typeof a === 'object' && typeof b === 'object') {
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        if (keysA.length !== keysB.length) return false;
        for (const key of keysA) {
            if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
            if (!deepEqual(a[key], b[key])) return false;
        }
        return true;
    }

    return false;
}

export class Expectation<T = any> {
    private isNot = false;

    constructor(private actual: T) {}

    get not(): Expectation<T> {
        const negated = new Expectation(this.actual);
        negated.isNot = !this.isNot;
        return negated;
    }

    toBe(expected: any): void {
        const pass = this.actual === expected;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${JSON.stringify(this.actual)} ${this.isNot ? 'NOT to be' : 'to be'} ${JSON.stringify(expected)}`
            );
        }
    }

    toEqual(expected: any): void {
        const pass = deepEqual(this.actual, expected);
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${JSON.stringify(this.actual)} ${this.isNot ? 'NOT to deeply equal' : 'to deeply equal'} ${JSON.stringify(expected)}`
            );
        }
    }

    toBeDefined(): void {
        const pass = this.actual !== undefined;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected value ${this.isNot ? 'NOT to be defined' : 'to be defined'}, but got ${this.actual}`
            );
        }
    }

    toBeUndefined(): void {
        const pass = this.actual === undefined;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected value ${this.isNot ? 'NOT to be undefined' : 'to be undefined'}, but got ${this.actual}`
            );
        }
    }

    toBeNull(): void {
        const pass = this.actual === null;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected value ${this.isNot ? 'NOT to be null' : 'to be null'}, but got ${this.actual}`
            );
        }
    }

    toBeTruthy(): void {
        const pass = Boolean(this.actual);
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected value ${this.isNot ? 'NOT to be truthy' : 'to be truthy'}, but got ${this.actual}`
            );
        }
    }

    toBeFalsy(): void {
        const pass = !Boolean(this.actual);
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected value ${this.isNot ? 'NOT to be falsy' : 'to be falsy'}, but got ${this.actual}`
            );
        }
    }

    toBeGreaterThan(expected: number): void {
        const pass = (this.actual as unknown as number) > expected;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${this.actual} ${this.isNot ? 'NOT to be greater than' : 'to be greater than'} ${expected}`
            );
        }
    }

    toBeGreaterThanOrEqual(expected: number): void {
        const pass = (this.actual as unknown as number) >= expected;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${this.actual} ${this.isNot ? 'NOT to be greater than or equal to' : 'to be greater than or equal to'} ${expected}`
            );
        }
    }

    toBeLessThan(expected: number): void {
        const pass = (this.actual as unknown as number) < expected;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${this.actual} ${this.isNot ? 'NOT to be less than' : 'to be less than'} ${expected}`
            );
        }
    }

    toBeLessThanOrEqual(expected: number): void {
        const pass = (this.actual as unknown as number) <= expected;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${this.actual} ${this.isNot ? 'NOT to be less than or equal to' : 'to be less than or equal to'} ${expected}`
            );
        }
    }

    toBeCloseTo(expected: number, numDigits: number = 2): void {
        const diff = Math.abs((this.actual as unknown as number) - expected);
        const pass = diff < Math.pow(10, -numDigits) / 2;
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${this.actual} ${this.isNot ? 'NOT to be close to' : 'to be close to'} ${expected} (precision: ${numDigits})`
            );
        }
    }

    toContain(item: any): void {
        let pass = false;
        if (typeof this.actual === 'string') {
            pass = this.actual.includes(item);
        } else if (Array.isArray(this.actual)) {
            pass = this.actual.some(el => deepEqual(el, item));
        }
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected ${JSON.stringify(this.actual)} ${this.isNot ? 'NOT to contain' : 'to contain'} ${JSON.stringify(item)}`
            );
        }
    }

    toMatch(pattern: RegExp | string): void {
        const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
        const pass = regex.test(String(this.actual));
        if (this.isNot ? pass : !pass) {
            throw new AssertionError(
                `Expected "${this.actual}" ${this.isNot ? 'NOT to match' : 'to match'} ${regex}`
            );
        }
    }

    toThrow(pattern?: string | RegExp): void {
        if (typeof this.actual !== 'function') {
            throw new AssertionError('Expected actual to be a function for toThrow assertion');
        }
        let threw = false;
        let thrownError: any = null;
        try {
            (this.actual as unknown as () => any)();
        } catch (err) {
            threw = true;
            thrownError = err;
        }

        if (this.isNot) {
            if (threw) {
                throw new AssertionError(`Expected function NOT to throw, but threw: ${thrownError?.message || thrownError}`);
            }
            return;
        }

        if (!threw) {
            throw new AssertionError('Expected function to throw, but it did not throw.');
        }

        if (pattern) {
            const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
            const message = thrownError?.message || String(thrownError);
            if (!regex.test(message)) {
                throw new AssertionError(`Expected thrown error message "${message}" to match ${regex}`);
            }
        }
    }
}

export function expect<T = any>(actual: T): Expectation<T> {
    return new Expectation<T>(actual);
}

// ---------------------------------------------------------------------
// Test Execution Engine
// ---------------------------------------------------------------------

export async function runSuites(options: { verbose?: boolean } = {}): Promise<RunnerSummary> {
    const startTime = Date.now();
    const suiteResults: SuiteResult[] = [];
    let totalTests = 0;
    let passedTests = 0;
    let failedTests = 0;

    console.log('\n=============================================================');
    console.log('       POS E2E TEST RUNNER - 4-TIER TEST EXECUTION');
    console.log('=============================================================\n');

    for (const suite of registeredSuites) {
        console.log(`\n\x1b[36m▶ Suite: ${suite.name}\x1b[0m`);
        const suiteStartTime = Date.now();
        const testResults: TestResult[] = [];
        let suitePassed = true;
        let beforeAllPassed = true;

        // Run beforeAll hooks
        for (const hook of suite.beforeAllHooks) {
            try {
                await hook();
            } catch (err: any) {
                console.error(`\x1b[31m  ✗ beforeAll hook failed: ${err.message}\x1b[0m`);
                beforeAllPassed = false;
                suitePassed = false;
            }
        }

        // Run tests
        for (const tc of suite.tests) {
            totalTests++;
            const testStartTime = Date.now();
            let testPassed = true;
            let testError: Error | undefined;

            if (!beforeAllPassed) {
                // Skip if beforeAll failed
                testPassed = false;
                testError = new Error('Skipped due to beforeAll failure');
                failedTests++;
                testResults.push({
                    name: tc.name,
                    passed: false,
                    durationMs: 0,
                    error: testError,
                });
                console.log(`  \x1b[33m- [SKIPPED] ${tc.name}\x1b[0m`);
                continue;
            }

            // Run beforeEach hooks
            for (const hook of suite.beforeEachHooks) {
                try {
                    await hook();
                } catch (err: any) {
                    testPassed = false;
                    testError = new Error(`beforeEach failed: ${err.message}`);
                    break;
                }
            }

            if (testPassed) {
                try {
                    await tc.fn();
                } catch (err: any) {
                    testPassed = false;
                    testError = err instanceof Error ? err : new Error(String(err));
                }
            }

            // Run afterEach hooks
            for (const hook of suite.afterEachHooks) {
                try {
                    await hook();
                } catch (err: any) {
                    if (testPassed) {
                        testPassed = false;
                        testError = new Error(`afterEach failed: ${err.message}`);
                    }
                }
            }

            const durationMs = Date.now() - testStartTime;
            if (testPassed) {
                passedTests++;
                console.log(`  \x1b[32m✓\x1b[0m ${tc.name} \x1b[90m(${durationMs}ms)\x1b[0m`);
            } else {
                suitePassed = false;
                failedTests++;
                console.log(`  \x1b[31m✗ ${tc.name}\x1b[0m \x1b[90m(${durationMs}ms)\x1b[0m`);
                if (testError) {
                    console.log(`    \x1b[31mError: ${testError.message}\x1b[0m`);
                    if (options.verbose && testError.stack) {
                        console.log(`    \x1b[90m${testError.stack.split('\n').slice(1, 4).join('\n    ')}\x1b[0m`);
                    }
                }
            }

            testResults.push({
                name: tc.name,
                passed: testPassed,
                durationMs,
                error: testError,
            });
        }

        // Run afterAll hooks
        for (const hook of suite.afterAllHooks) {
            try {
                await hook();
            } catch (err: any) {
                console.error(`\x1b[31m  ✗ afterAll hook failed: ${err.message}\x1b[0m`);
            }
        }

        const suiteDurationMs = Date.now() - suiteStartTime;
        suiteResults.push({
            name: suite.name,
            tests: testResults,
            passed: suitePassed,
            durationMs: suiteDurationMs,
        });
    }

    const durationMs = Date.now() - startTime;
    const passedSuites = suiteResults.filter(s => s.passed).length;
    const failedSuites = suiteResults.length - passedSuites;

    console.log('\n=============================================================');
    console.log('                      TEST RUN SUMMARY');
    console.log('=============================================================');

    if (failedTests > 0) {
        console.log('\x1b[31mFAILED TESTS:\x1b[0m');
        for (const suite of suiteResults) {
            for (const t of suite.tests) {
                if (!t.passed) {
                    console.log(`  \x1b[31m✗ [${suite.name}] ${t.name}\x1b[0m`);
                    if (t.error) {
                        console.log(`    \x1b[33m${t.error.message}\x1b[0m`);
                    }
                }
            }
        }
        console.log('-------------------------------------------------------------');
    }

    console.log(`Suites:  ${passedSuites === registeredSuites.length ? '\x1b[32m' : '\x1b[31m'}${passedSuites} passed\x1b[0m, ${failedSuites} failed, ${registeredSuites.length} total`);
    console.log(`Tests:   ${failedTests === 0 ? '\x1b[32m' : '\x1b[31m'}${passedTests} passed\x1b[0m, ${failedTests} failed, ${totalTests} total`);
    console.log(`Time:    ${(durationMs / 1000).toFixed(2)}s`);
    console.log('=============================================================\n');

    return {
        totalSuites: registeredSuites.length,
        passedSuites,
        failedSuites,
        totalTests,
        passedTests,
        failedTests,
        durationMs,
        suites: suiteResults,
    };
}

export function clearSuites(): void {
    registeredSuites.length = 0;
    currentSuite = null;
}

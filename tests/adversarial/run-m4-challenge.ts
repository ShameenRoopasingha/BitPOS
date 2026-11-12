// Master Runner for Challenger M4-1 Adversarial Verification
import '../e2e/bootstrap';
import { runSuites } from '../e2e/runner';
import { registerM4ChallengeTests } from './m4-challenge.spec';

async function main(): Promise<void> {
    console.log('\n=============================================================');
    console.log('    CHALLENGER M4-1: ADVERSARIAL & STRESS VERIFICATION RUN   ');
    console.log('=============================================================\n');

    registerM4ChallengeTests();

    const summary = await runSuites({ verbose: true });

    console.log('\n-------------------------------------------------------------');
    console.log(`Suites Run: ${summary.totalSuites} (Passed: ${summary.passedSuites}, Failed: ${summary.failedSuites})`);
    console.log(`Tests Run:  ${summary.totalTests} (Passed: ${summary.passedTests}, Failed: ${summary.failedTests})`);
    console.log(`Duration:   ${summary.durationMs}ms`);
    console.log('-------------------------------------------------------------\n');

    if (summary.failedTests > 0) {
        console.error(`FAILED: ${summary.failedTests} challenge tests failed.`);
        process.exit(1);
    } else {
        console.log('ALL M4 ADVERSARIAL CHALLENGES PASSED!');
        process.exit(0);
    }
}

main().catch((err) => {
    console.error('Fatal challenge runner error:', err);
    process.exit(1);
});

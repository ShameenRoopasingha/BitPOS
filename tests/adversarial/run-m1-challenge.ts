// Master Runner for Challenger M1-1 Adversarial Verification
import '../e2e/bootstrap';
import { runSuites } from '../e2e/runner';
import { registerIpcControllerStressTests } from './m1-ipc-controllers.spec';
import { registerLowStockStressTests } from './m1-low-stock.spec';

async function main(): Promise<void> {
    console.log('\n=============================================================');
    console.log('    CHALLENGER M1-1: ADVERSARIAL & STRESS VERIFICATION RUN   ');
    console.log('=============================================================\n');

    registerIpcControllerStressTests();
    registerLowStockStressTests();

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
        console.log('ALL ADVERSARIAL CHALLENGES PASSED!');
        process.exit(0);
    }
}

main().catch((err) => {
    console.error('Fatal challenge runner error:', err);
    process.exit(1);
});

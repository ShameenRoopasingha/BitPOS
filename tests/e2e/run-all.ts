// Master E2E Test Suite Runner
// Executes all 4 Tiers of E2E Tests across all modules of POS & IMS.

import './bootstrap';
import { runSuites } from './runner';

// Tier 1: Feature Coverage
import { registerProductFeatureTests } from './tier1-features/products.spec';
import { registerCategoryFeatureTests } from './tier1-features/categories.spec';
import { registerInventoryFeatureTests } from './tier1-features/inventory.spec';
import { registerCustomerFeatureTests } from './tier1-features/customers.spec';
import { registerSaleFeatureTests } from './tier1-features/sales.spec';
import { registerReturnFeatureTests } from './tier1-features/returns.spec';
import { registerDiscountFeatureTests } from './tier1-features/discounts.spec';
import { registerSupplierFeatureTests } from './tier1-features/suppliers.spec';
import { registerPurchaseOrderFeatureTests } from './tier1-features/purchaseOrders.spec';

// Tier 2: Boundary & Corner Cases
import { registerProductBoundaryTests } from './tier2-boundaries/products-boundaries.spec';
import { registerCategoryBoundaryTests } from './tier2-boundaries/categories-boundaries.spec';
import { registerInventoryBoundaryTests } from './tier2-boundaries/inventory-boundaries.spec';
import { registerCustomerBoundaryTests } from './tier2-boundaries/customers-boundaries.spec';
import { registerSaleBoundaryTests } from './tier2-boundaries/sales-boundaries.spec';
import { registerReturnBoundaryTests } from './tier2-boundaries/returns-boundaries.spec';
import { registerDiscountBoundaryTests } from './tier2-boundaries/discounts-boundaries.spec';
import { registerSupplierBoundaryTests } from './tier2-boundaries/suppliers-boundaries.spec';
import { registerPurchaseOrderBoundaryTests } from './tier2-boundaries/purchaseOrders-boundaries.spec';
import { registerM1AdversarialChallengeTests } from './tier2-boundaries/m1-adversarial-challenge.spec';
import { registerM2AdversarialChallengeTests } from './tier2-boundaries/m2-adversarial-challenge.spec';
import { registerM3AdversarialChallengeTests } from './tier2-boundaries/m3-adversarial-challenge.spec';

// Tier 3: Cross-Feature Combinations
import { registerCrossFeatureTests } from './tier3-combinations/cross-feature.spec';

// Tier 4: Real-World Scenarios
import { registerRealWorldScenarioTests } from './tier4-scenarios/real-world-scenarios.spec';

async function main(): Promise<void> {
    console.log('\nRegistering E2E 4-Tier Test Suites...');

    // 1. Tier 1: Feature Coverage
    registerProductFeatureTests();
    registerCategoryFeatureTests();
    registerInventoryFeatureTests();
    registerCustomerFeatureTests();
    registerSaleFeatureTests();
    registerReturnFeatureTests();
    registerDiscountFeatureTests();
    registerSupplierFeatureTests();
    registerPurchaseOrderFeatureTests();

    // 2. Tier 2: Boundary & Corner Cases
    registerProductBoundaryTests();
    registerCategoryBoundaryTests();
    registerInventoryBoundaryTests();
    registerCustomerBoundaryTests();
    registerSaleBoundaryTests();
    registerReturnBoundaryTests();
    registerDiscountBoundaryTests();
    registerSupplierBoundaryTests();
    registerPurchaseOrderBoundaryTests();
    registerM1AdversarialChallengeTests();
    registerM2AdversarialChallengeTests();
    registerM3AdversarialChallengeTests();

    // 3. Tier 3: Cross-Feature Combinations
    registerCrossFeatureTests();

    // 4. Tier 4: Real-World Scenarios
    registerRealWorldScenarioTests();

    const summary = await runSuites({ verbose: true });

    if (summary.failedTests > 0) {
        console.error(`\n\x1b[31mE2E Test Run Failed: ${summary.failedTests} test(s) failed out of ${summary.totalTests}.\x1b[0m\n`);
        process.exit(1);
    } else {
        console.log(`\n\x1b[32mAll ${summary.totalTests} tests across ${summary.totalSuites} suites passed successfully!\x1b[0m\n`);
        process.exit(0);
    }
}

main().catch((err) => {
    console.error('Fatal runner execution error:', err);
    process.exit(1);
});

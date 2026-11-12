# Plan: POS CRUD Bug Scan, Fix, and Verification

## Objective
Scan the entire POS application codebase for CRUD bugs, missing validations, and data inconsistencies, implement targeted fixes, rigorously verify through independent reviewers, challengers, and auditor, and produce a detailed summary report.

## Phases
1. **Phase 0: Architecture & Codebase Discovery (Survey)**
   - Dispatch 3 Explorers across complementary areas:
     - Explorer 1: Core backend / services / data models & DB layer CRUD operations
     - Explorer 2: API routes / controllers / validation layers & business logic CRUD operations
     - Explorer 3: Frontend / UI state management / API integration & client-side CRUD handling
   - Merge survey reports into comprehensive Feature Inventory & Bug Catalog in `PROJECT.md`.

2. **Phase 1: Milestone Decomposition**
   - Group verified bugs into cohesive, non-overlapping milestones.
   - Establish code layout and write ownership boundaries.

3. **Phase 2: Milestone Execution (Iteration Loop)**
   - For each milestone:
     - Explorer refinement (analyze root cause & fix strategy)
     - Worker (implement fixes + run build/tests)
     - Independent Reviewers (verify logic & no regressions)
     - Challengers (stress-test edge cases & empirical verification)
     - Forensic Auditor (verify authenticity and rule out cheats/stubs)
     - Gate evaluation: Pass or iterate.

4. **Phase 3: Final Verification & Reporting**
   - Independent confirmation of all fixes.
   - Produce final comprehensive summary report documenting issues found, impact, and code changes made.
   - Send completion message to parent.

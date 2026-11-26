#!/usr/bin/env bash
# Runs migrations + tests against a throwaway database on a local PostgreSQL.
# Usage: PGHOST=/tmp/pgt PGPORT=5544 PGUSER=postgres ./supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists unfinished_test" -c "create database unfinished_test"
for f in supabase/tests/00_stub.sql supabase/migrations/*.sql supabase/tests/01_rls_workflows.sql; do $P -d unfinished_test -f "$f" | grep -E "PASSED" || true; done

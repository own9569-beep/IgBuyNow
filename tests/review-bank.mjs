// Print one rollback-only PostgreSQL test, run on a schema at the preceding migration.
// The test requires an existing administrator. Production rows are never used as test orders.
import {readFileSync} from 'node:fs';
let migration=readFileSync('supabase/migrations/20261216181000_review_and_bank_events.sql','utf8');
let test=readFileSync('tests/review-bank.sql','utf8');
let sql='begin; create temp table test_secret(singleton boolean,fingerprint text);\n';
for(const src of ['ig_payments.market_orders','ig_payments.market_events','public.site_notifications','public.market_listings','public.listings']){
 const name=src.split('.')[1];
 sql+='create temp table '+name+' (like '+src+' including defaults including constraints);\n';
 migration=migration.replaceAll(src,'pg_temp.'+name);
 test=test.replaceAll(src,'pg_temp.'+name);
}
console.log(sql+migration.replaceAll('from ig_payments.config','from pg_temp.test_secret')+'\n'+test+'\nselect true as passed; rollback;');

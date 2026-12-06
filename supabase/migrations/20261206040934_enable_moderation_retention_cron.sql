create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('hintdrop-moderation-retention', '30 8 * * *', $$select * from hintdrop_maintenance.clean_moderation(true);$$);

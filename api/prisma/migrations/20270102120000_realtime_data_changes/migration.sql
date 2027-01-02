-- Live UI updates (core/realtime/data-changes.service.ts). Every committed write to an organization's data sends one
-- `lq_data_changed` notification {o: organization id, t: table, x: transaction id}. Postgres delivers notifications only
-- after COMMIT (never for a rolled-back write) and folds identical ones of one transaction into one, so a bulk update
-- costs one message. The API attaches this function as the `lq_realtime_change` row trigger at startup: directly on
-- tables with `organization_id`, and on child tables through their foreign key to such a table, with the arguments
-- (fk column, parent table, parent key column, parent key type).
CREATE OR REPLACE FUNCTION lq_realtime_notify() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    rec record;
    org text;
    fk text;
BEGIN
    IF TG_OP = 'DELETE' THEN rec := OLD; ELSE rec := NEW; END IF;
    IF TG_NARGS = 0 THEN
        org := rec.organization_id;
    ELSE
        EXECUTE format('SELECT ($1).%I::text', TG_ARGV[0]) INTO fk USING rec;
        IF fk IS NULL THEN RETURN NULL; END IF;
        EXECUTE format('SELECT organization_id::text FROM %I WHERE %I = $1::%s', TG_ARGV[1], TG_ARGV[2], TG_ARGV[3]) INTO org USING fk;
    END IF;
    IF org IS NOT NULL THEN
        PERFORM pg_notify('lq_data_changed', json_build_object('o', org, 't', TG_TABLE_NAME, 'x', txid_current())::text);
    END IF;
    RETURN NULL;
END
$$;

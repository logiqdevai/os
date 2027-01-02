-- Live UI updates: child tables reach their organization through a chain of foreign keys (e.g. proposal_sections →
-- proposal_versions → proposals). Arguments: the row's fk column, then per hop (parent table, parent key column, parent
-- key type) and, between hops, the fk column of that parent that leads to the next one.
CREATE OR REPLACE FUNCTION lq_realtime_notify() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    rec record;
    org text;
    v text;
    i int := 1;
BEGIN
    IF TG_OP = 'DELETE' THEN rec := OLD; ELSE rec := NEW; END IF;
    IF TG_NARGS = 0 THEN
        org := rec.organization_id;
    ELSE
        EXECUTE format('SELECT ($1).%I::text', TG_ARGV[0]) INTO v USING rec;
        WHILE v IS NOT NULL AND i + 2 < TG_NARGS LOOP
            IF i + 3 < TG_NARGS THEN
                EXECUTE format('SELECT %I::text FROM %I WHERE %I = $1::%s', TG_ARGV[i + 3], TG_ARGV[i], TG_ARGV[i + 1], TG_ARGV[i + 2]) INTO v USING v;
                i := i + 4;
            ELSE
                EXECUTE format('SELECT organization_id::text FROM %I WHERE %I = $1::%s', TG_ARGV[i], TG_ARGV[i + 1], TG_ARGV[i + 2]) INTO org USING v;
                EXIT;
            END IF;
        END LOOP;
    END IF;
    IF org IS NOT NULL THEN
        PERFORM pg_notify('lq_data_changed', json_build_object('o', org, 't', TG_TABLE_NAME, 'x', txid_current())::text);
    END IF;
    RETURN NULL;
END
$$;

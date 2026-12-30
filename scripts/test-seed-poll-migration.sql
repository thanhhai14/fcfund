-- Run against the isolated synthetic test DB only. The migration and fixtures roll back.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $$ BEGIN
  IF current_database() <> 'fcfund_podium_test' THEN RAISE EXCEPTION 'Wrong DB'; END IF;
END $$;
-- MIGRATION
DO $$
DECLARE c uuid; a uuid; m uuid; p uuid;
BEGIN
  SELECT id,club_id INTO STRICT a,c FROM users LIMIT 1;
  SELECT id INTO STRICT m FROM members WHERE club_id=c LIMIT 1;
  INSERT INTO seed_polls(club_id,created_by,title,starts_at,ends_at) VALUES(c,a,'Test',now(),now()+interval '1 day') RETURNING id INTO p;
  BEGIN
    INSERT INTO seed_polls(club_id,created_by,title,starts_at,ends_at) VALUES(c,a,'Duplicate',now(),now()+interval '1 day');
    RAISE EXCEPTION 'Duplicate allowed';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO seed_poll_members(poll_id,member_id,name,goalkeeper) VALUES(p,m,'Test',true);
  INSERT INTO seed_poll_ballots(poll_id,voter_id) VALUES(p,m);
  BEGIN
    INSERT INTO seed_poll_ballots(poll_id,voter_id) VALUES(p,m);
    RAISE EXCEPTION 'Two ballots';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO seed_poll_ratings VALUES(p,m,gen_random_uuid(),1);
    RAISE EXCEPTION 'Foreign target';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    INSERT INTO seed_poll_ratings VALUES(p,m,m,8);
    RAISE EXCEPTION 'Bad tier';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO seed_poll_ratings VALUES(p,m,m,0);
  UPDATE seed_polls SET closed_at=now() WHERE id=p;
  INSERT INTO seed_polls(club_id,created_by,title,starts_at,ends_at) VALUES(c,a,'Next',now(),now()+interval '1 day');
END $$;
ROLLBACK;

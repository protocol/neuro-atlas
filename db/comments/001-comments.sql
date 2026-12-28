-- Chart comments (docs/chart-comments.md). Apply explicitly with a private migration role; never at request time.
BEGIN;
CREATE SCHEMA IF NOT EXISTS atlas_comments;
CREATE TABLE atlas_comments.comments (
  id uuid PRIMARY KEY,
  chart text NOT NULL CHECK (chart ~ '^[a-z0-9-]{1,120}$'),
  -- One level of threading: a reply's parent is always a top-level comment (enforced by the service and the trigger below).
  parent_id uuid REFERENCES atlas_comments.comments(id),
  author_uid text NOT NULL CHECK (length(author_uid) BETWEEN 1 AND 100),
  author_name text NOT NULL CHECK (length(author_name) <= 200),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  -- Optional point on the chart, as fractions of the plot box.
  pin jsonb CHECK (pin IS NULL OR (jsonb_typeof(pin->'x') = 'number' AND jsonb_typeof(pin->'y') = 'number')),
  -- The chart's exploration query string when the comment was written (standaloneChartParams), so readers can see that view.
  view text CHECK (view IS NULL OR length(view) <= 600),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
CREATE INDEX comments_by_chart ON atlas_comments.comments(chart, created_at) WHERE deleted_at IS NULL;
CREATE FUNCTION atlas_comments.one_level() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (SELECT 1 FROM atlas_comments.comments p WHERE p.id = NEW.parent_id AND (p.parent_id IS NOT NULL OR p.chart <> NEW.chart)) THEN
    RAISE EXCEPTION 'replies are one level deep and stay on their chart';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER comments_one_level BEFORE INSERT ON atlas_comments.comments FOR EACH ROW EXECUTE FUNCTION atlas_comments.one_level();
CREATE TABLE atlas_comments.reactions (
  comment_id uuid NOT NULL REFERENCES atlas_comments.comments(id),
  member_uid text NOT NULL CHECK (length(member_uid) BETWEEN 1 AND 100),
  reaction text NOT NULL CHECK (reaction IN ('agree', 'question', 'love')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, member_uid, reaction)
);
COMMIT;

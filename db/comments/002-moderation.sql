-- Additive migration. Apply with the migration role before granting moderation.
BEGIN;
CREATE INDEX comments_by_author_recent ON atlas_comments.comments(author_uid, created_at DESC);
CREATE TABLE atlas_comments.moderation_log (
  comment_id uuid PRIMARY KEY REFERENCES atlas_comments.comments(id),
  moderator_uid text NOT NULL CHECK (length(moderator_uid) BETWEEN 1 AND 100),
  removed_at timestamptz NOT NULL
);
COMMIT;
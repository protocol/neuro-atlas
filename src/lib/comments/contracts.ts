/** Browser-safe shapes for chart comments (docs/chart-comments.md). No member id other than the viewer's own "mine" flags. */
export const COMMENT_REACTIONS = ["agree", "question", "love"] as const;
export type CommentReaction = (typeof COMMENT_REACTIONS)[number];
export type CommentPin = { x: number; y: number };
export type ChartComment = {
  id: string;
  parentId: string | null;
  author: string;
  mine: boolean;
  body: string;
  pin: CommentPin | null;
  /** The chart's exploration query string the author was looking at, or null for the default view. */
  view: string | null;
  createdAt: string;
  edited: boolean;
  reactions: Record<CommentReaction, { count: number; mine: boolean }>;
  replies: ChartComment[];
};
/** Signed-out readers get who is talking and how much, never what was said. */
export type CommentTeaser = { count: number; people: string[] };
export type CommentOverview = { enabled: false } | { enabled: true; charts: Record<string, CommentTeaser> };
export type CommentThread =
  | { enabled: false }
  | { enabled: true; signedIn: false; teaser: CommentTeaser }
  | { enabled: true; signedIn: true; viewer: string; canModerate: boolean; comments: ChartComment[] };

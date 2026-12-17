'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Loader2,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Pagination } from '@/components/ui/pagination';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  canMutateComment,
  formatDateTime,
  getInitials,
} from '@/lib/task-helpers';
import { track } from '@/lib/tracker';
import type { PaginatedResponse, TaskComment } from '@/lib/types';
import { useCurrentUser } from '@/providers/auth-provider';

const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Comment text is required')
    .max(2000, 'Comment must be at most 2000 characters'),
});

type CommentFormValues = z.infer<typeof commentSchema>;

export function TaskCommentsSection({
  taskId,
  onCommentAdded,
}: {
  taskId: string;
  onCommentAdded?: (comment: TaskComment) => void;
}) {
  const { user } = useCurrentUser();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const limit = 20;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const commentsQuery = useQuery({
    queryKey: ['tasks', taskId, 'comments', page, limit],
    queryFn: () =>
      apiFetch<PaginatedResponse<TaskComment>>(
        `/tasks/${taskId}/comments?page=${page}&limit=${limit}`,
      ),
    placeholderData: keepPreviousData,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: '' },
  });

  const createCommentMutation = useMutation({
    mutationFn: (body: string) =>
      apiFetch<TaskComment>(`/tasks/${taskId}/comments`, {
        method: 'POST',
        body: { body },
      }),
    onSuccess: async (created) => {
      reset({ body: '' });
      setSubmitError(null);
      track('comment_added', {
        taskId,
        commentId: created.id,
        bodyLength: created.body.length,
      });
      onCommentAdded?.(created);
      await queryClient.invalidateQueries({
        queryKey: ['tasks', taskId, 'comments'],
      });
      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to add comment. Please try again.');
      }
    },
  });

  const updateCommentMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) =>
      apiFetch<TaskComment>(`/comments/${id}`, {
        method: 'PATCH',
        body: { body },
      }),
    onSuccess: async () => {
      setEditingId(null);
      setEditDraft('');
      setEditError(null);
      await queryClient.invalidateQueries({
        queryKey: ['tasks', taskId, 'comments'],
      });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setEditError(err.message);
      } else {
        setEditError('Failed to save edited comment.');
      }
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deleted: boolean; id: string }>(`/comments/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['tasks', taskId, 'comments'],
      });
      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const onSubmitNewComment = async (values: CommentFormValues) => {
    await createCommentMutation.mutateAsync(values.body.trim());
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setEditError('Comment text cannot be empty.');
      return;
    }
    if (trimmed.length > 2000) {
      setEditError('Comment must be at most 2000 characters.');
      return;
    }
    await updateCommentMutation.mutateAsync({ id: commentId, body: trimmed });
  };

  const commentsData = commentsQuery.data;

  return (
    <section
      aria-labelledby="task-comments-heading"
      className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare
            className="h-4 w-4 text-slate-600"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2
            id="task-comments-heading"
            className="text-base font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            Comments {commentsData ? `(${commentsData.total})` : ''}
          </h2>
        </div>
      </div>

      {commentsQuery.isLoading ? (
        <div role="status" className="mt-4 space-y-3">
          <p className="text-xs text-slate-600">Loading comments...</p>
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-100 bg-slate-50 p-3"
            >
              <div className="h-4 w-32 rounded bg-slate-200" />
              <div className="mt-2 h-4 w-3/4 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : commentsQuery.isError ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4"
        >
          <p className="text-sm text-red-800">
            {commentsQuery.error instanceof ApiError
              ? commentsQuery.error.message
              : 'Could not load task comments.'}
          </p>
          <button
            type="button"
            onClick={() => void commentsQuery.refetch()}
            className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-red-400 bg-white px-3.5 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
          >
            Retry loading comments
          </button>
        </div>
      ) : commentsData && commentsData.items.length === 0 ? (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm text-slate-700">
            No comments on this task yet. Share progress or ask a question below.
          </p>
        </div>
      ) : commentsData ? (
        <div
          className={`mt-4 space-y-4 transition-opacity ${
            commentsQuery.isPlaceholderData ? 'opacity-70' : 'opacity-100'
          }`}
        >
          <ul className="space-y-3">
            {commentsData.items.map((comment) => {
              const editable = canMutateComment(user, comment.authorId);
              const isEditing = editingId === comment.id;
              const wasEdited = comment.updatedAt !== comment.createdAt;

              return (
                <li
                  key={comment.id}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span
                        aria-hidden="true"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-semibold text-white"
                      >
                        {getInitials(comment.author.name)}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {comment.author.name}
                      </span>
                      <span className="tabular-nums">
                        {formatDateTime(comment.createdAt)}
                      </span>
                      {wasEdited ? (
                        <span className="text-slate-500">(edited)</span>
                      ) : null}
                    </div>

                    {editable && !isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(comment.id);
                            setEditDraft(comment.body);
                            setEditError(null);
                          }}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                        >
                          <Pencil
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={deleteCommentMutation.isPending}
                          onClick={() => deleteCommentMutation.mutate(comment.id)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900 disabled:opacity-50"
                        >
                          <Trash2
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Delete</span>
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {isEditing ? (
                    <div className="mt-3 space-y-2">
                      <label
                        htmlFor={`edit-comment-${comment.id}`}
                        className="sr-only"
                      >
                        Edit comment
                      </label>
                      <textarea
                        id={`edit-comment-${comment.id}`}
                        rows={3}
                        value={editDraft}
                        onChange={(event) => setEditDraft(event.target.value)}
                        className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none sm:text-sm"
                      />
                      {editError ? (
                        <p className="text-xs text-red-700">{editError}</p>
                      ) : null}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft('');
                            setEditError(null);
                          }}
                          className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={updateCommentMutation.isPending}
                          onClick={() => void handleSaveEdit(comment.id)}
                          className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-400"
                        >
                          {updateCommentMutation.isPending
                            ? 'Saving...'
                            : 'Save comment'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
                      {comment.body}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {commentsData.totalPages > 1 ? (
            <Pagination
              ariaLabel="Task comments pagination"
              page={commentsData.page}
              limit={commentsData.limit}
              total={commentsData.total}
              totalPages={commentsData.totalPages}
              itemLabel={commentsData.total === 1 ? 'comment' : 'comments'}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          ) : null}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit(onSubmitNewComment)}
        noValidate
        className="mt-5 border-t border-slate-200 pt-4"
      >
        <label
          htmlFor="new-comment-body"
          className="block text-sm font-medium text-slate-800"
        >
          Add a comment
        </label>
        <textarea
          id="new-comment-body"
          rows={3}
          placeholder="Write an update or note for this task..."
          aria-invalid={Boolean(errors.body)}
          aria-describedby={errors.body ? 'new-comment-error' : undefined}
          {...register('body')}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none sm:text-sm"
        />
        {errors.body ? (
          <p id="new-comment-error" className="mt-1.5 text-xs text-red-700">
            {errors.body.message}
          </p>
        ) : null}
        {submitError ? (
          <p role="alert" className="mt-1.5 text-xs text-red-700">
            {submitError}
          </p>
        ) : null}
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={isSubmitting || createCommentMutation.isPending}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:bg-slate-400"
          >
            {isSubmitting || createCommentMutation.isPending ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Posting...</span>
              </>
            ) : (
              <>
                <Send
                  className="h-4 w-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Post comment</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}

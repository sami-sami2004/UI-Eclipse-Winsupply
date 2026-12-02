import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { CommentService } from '../../services/comment.service';
import { CommentCard } from '../comment-card/comment-card';
import { catchError, of, switchMap } from 'rxjs';
import { BookComment } from '../../models/book-comment';

@Component({
  imports: [CommentCard],
  selector: 'app-comment-thread',
  styleUrl: './comment-thread.scss',
  templateUrl: './comment-thread.html',
})
export class CommentThread {
  private readonly commentService = inject(CommentService);
  private readonly injector = inject(Injector);
  private readonly commentList = viewChild<ElementRef<HTMLElement>>('commentList');

  readonly reviewId = input.required<number>();
  readonly isValidReviewId = computed(() => Number.isInteger(this.reviewId()) && this.reviewId() > 0);

  readonly comments = toSignal(
    toObservable(this.reviewId).pipe(
      switchMap(id =>
        Number.isInteger(id) && id > 0
          ? this.commentService.getComments(id).pipe(catchError(() => of<BookComment[]>([])))
          : of<BookComment[]>([])
      )
    ),
    { initialValue: [] as BookComment[] }
  );

  readonly allComments = computed(() => {
    const fetched = this.comments();
    const fetchedIds = new Set(fetched.map(c => c.commentId));
    const postedHere = this.commentService
      .localComments()
      .filter(c => c.reviewId === this.reviewId() && !fetchedIds.has(c.commentId));
    return [...fetched, ...postedHere];
  });

  newCommentText = signal('');
  isPosting = signal(false);
  postError = signal<string | null>(null);

  onInput(event: Event) {
    this.newCommentText.set((event.target as HTMLInputElement).value);
  }

  addComment(): void {
    if (!this.isValidReviewId() || this.isPosting()) return;

    this.isPosting.set(true);
    this.postError.set(null);

    this.commentService.addComment(this.reviewId(), this.newCommentText()).subscribe({
      next: () => {
        this.newCommentText.set('');
        this.isPosting.set(false);

        afterNextRender(
          () => {
            const list = this.commentList()?.nativeElement;
            list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
          },
          { injector: this.injector }
        );
      },
      error: () => {
        this.isPosting.set(false);
        this.postError.set('Could not post your comment. Please try again.');
      },
      complete: () => this.isPosting.set(false),
    });
  }
}
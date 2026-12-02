import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, map, tap } from 'rxjs';
import { BookComment } from '../models/book-comment';
import { ApiService } from '../../../services/api.service';

/** Comment as the Bookish backend sends it (datePosted is [year, month, day, hour, minute]). */
interface ApiComment {
  commentId: number;
  reviewId: number;
  commentText: string;
  datePosted: string | number[];
}

@Injectable({ providedIn: 'root' })
export class CommentService {
  private readonly apiService = inject(ApiService);

  /** Comments posted during this visit, shown right away without reloading. */
  private readonly _localComments = signal<BookComment[]>([]);
  readonly localComments = this._localComments.asReadonly();

  /** GET /comment/review/{reviewId} */
  getComments(reviewId: number): Observable<BookComment[]> {
    return this.apiService
      .get<ApiComment[]>(`comment/review/${reviewId}`)
      .pipe(
        map(response => (Array.isArray(response.data) ? response.data : [])),
        map(list => list.map(c => this.toBookComment(c, reviewId)))
      );
  }

  /** POST /comment: saves the comment in the database. */
  addComment(reviewId: number, text: string): Observable<BookComment> {
    const trimmed = text.trim();
    if (!trimmed) return EMPTY;

    const now = new Date();
    const body = {
      reviewId,
      commentText: trimmed,
      // Same [year, month, day, hour, minute, second] format the backend sends back
      datePosted: [
        now.getFullYear(),
        now.getMonth() + 1,
        now.getDate(),
        now.getHours(),
        now.getMinutes(),
        now.getSeconds(),
      ],
    };

    return this.apiService.post<ApiComment>('comment', body).pipe(
      map(response => this.toBookComment(response.data, reviewId)),
      tap(saved => this._localComments.update(list => [...list, saved]))
    );
  }

  private toBookComment(c: ApiComment, fallbackReviewId: number): BookComment {
    return {
      commentId: c.commentId,
      reviewId: c.reviewId ?? fallbackReviewId,
      commentText: c.commentText,
      datePosted: this.toIsoDate(c.datePosted),
    };
  }

  /** Converts the backend's [2026, 9, 21, 10, 0] date array into an ISO string. */
  private toIsoDate(value: string | number[] | null | undefined): string {
    if (Array.isArray(value)) {
      const [year, month, day, hour = 0, minute = 0, second = 0] = value;
      return new Date(year, month - 1, day, hour, minute, second).toISOString();
    }
    return value ?? '';
  }
}
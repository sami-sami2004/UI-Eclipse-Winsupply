
/**
 * Review detail page. Route `/review/:id`.
 *
 * Loads a review by its ID and displays its book title.
 */
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal
} from '@angular/core';
import { ApiService } from '../services/api.service';
import { Router, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ReviewService } from '../services/review-list.service';
import { CommentThread } from '../features/comments/components/comment-thread/comment-thread'; // ← added

interface Review {
  reviewId: number;
  bookId: number;
  rating: number;
  reviewText: string;
  isRecommended: boolean;
  datePosted: string;
}

interface Book {
  title: string;
  author: string;
  genreId: number;
  pageCount: number;
}

interface Genre {
  genreName: string;
}

const NUMERIC_ID = /^\d+$/;

@Component({
  selector: 'app-review-detail',
  standalone: true,
  imports: [RouterModule, CommentThread],
  templateUrl: './review-detail.component.html',
  styleUrl: './review-detail.component.scss'
})
export class ReviewDetailComponent {
  id = input.required<string>();

  private readonly reviewService = inject(ReviewService);
  private readonly apiService = inject(ApiService);
  private readonly router = inject(Router);

  review = signal<Review | null>(null);
  bookTitle = signal<string>('Loading book...');
  bookAuthor = signal<string>('Loading author...');
  bookGenre = signal<string>('Loading genre...');
  bookPageCount = signal<number | null>(null);
  isLoading = signal(false);
  error = signal<string | null>(null);

  private requestSeq = 0;

  readonly formattedDate = computed(() => {
    const currentReview = this.review();

    if (!currentReview) {
      return 'Not set';
    }

    return this.formatDateValue(currentReview.datePosted);
  });

  constructor() {
    effect(() => {
      const reviewId = this.id();

      if (reviewId) {
        void this.loadReview(reviewId);
      } else {
        this.router.navigate(['/review/list']);
      }
    });
  }

  /** Loads one review by its ID. */
  private async loadReview(id: string): Promise<void> {
    if (!NUMERIC_ID.test(id)) {
      this.error.set('Invalid review ID');
      this.review.set(null);
      return;
    }

    const seq = ++this.requestSeq;
    const numericId = Number(id);

    this.isLoading.set(true);
    this.error.set(null);
    this.review.set(null);
    this.bookTitle.set('Loading book...');
    this.bookAuthor.set('Loading author...');
    this.bookGenre.set('Loading genre...');
    this.bookPageCount.set(null);

    try {
      const review = await firstValueFrom(
        this.reviewService.getReviewById(numericId)
      );

      if (seq !== this.requestSeq || this.id() !== id) {
        return;
      }

      this.review.set(review);

      await this.loadBookDetails(review.bookId, seq);

    } catch {
      if (seq !== this.requestSeq || this.id() !== id) {
        return;
      }

      this.error.set('Failed to load review');
      this.review.set(null);

    } finally {
      if (seq === this.requestSeq) {
        this.isLoading.set(false);
      }
    }
  }

  /** Loads the title and genre of the book associated with the review. */
  private async loadBookDetails(
    bookId: number,
    seq: number
  ): Promise<void> {
    try {
      const book = await firstValueFrom(
        this.apiService.get<Book>(
          `book/${bookId}`
        )
      );

      const genre = await firstValueFrom(
        this.apiService.get<Genre>(
          `genres/${book.data.genreId}`
        )
      );

      if (seq === this.requestSeq) {
        this.bookTitle.set(book.data.title);
        this.bookGenre.set(genre.data.genreName);
        this.bookAuthor.set(book.data.author || 'Unknown author');
        this.bookPageCount.set(book.data.pageCount);
      }

    } catch {
      if (seq === this.requestSeq) {
        this.bookTitle.set(`Book #${bookId}`);
        this.bookGenre.set('Unknown genre');
        this.bookAuthor.set('Unknown author');
        this.bookPageCount.set(null);
      }
    }
  }

  /** Deletes the current review. */
  onDelete(): void {
    const currentReview = this.review();

    if (!currentReview) {
      return;
    }

    if (!confirm('Are you sure you want to delete this review?')) {
      return;
    }

    this.reviewService.deleteReview(currentReview.reviewId).subscribe({
      next: () => {
        this.router.navigate(['/review/list']);
      },
      error: (err) => {
        console.error('Failed to delete review:', err);
        this.error.set('Failed to delete review');
      }
    });
  }

  /** Returns to the Review List. */
  onBack(): void {
    this.router.navigate(['/review/list']);
  }

  /** Formats the date the review was posted. */
  private formatDateValue(
    date: Date | string | null | undefined
  ): string {
    if (!date) return 'Not set';

    const d = new Date(date);

    if (Number.isNaN(d.getTime())) return 'Not set';

    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
}

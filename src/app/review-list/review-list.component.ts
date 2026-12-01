
/**
 * Review list page. Route `/review/list`.
 *
 * Loads reviews from ReviewService, filters client-side
 * via reactive form controls, and paginates results.
 */
import {
  Component,
  OnInit,
  computed,
  signal,
  inject,
  DestroyRef,
  effect,
  untracked
} from '@angular/core';
import { ApiService } from '../services/api.service';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  debounceTime,
  distinctUntilChanged,
  combineLatest,
  startWith,
  Subject,
  switchMap,
  catchError,
  of,
  tap,
  forkJoin,
  map
} from 'rxjs';

import {
  ReviewService,
  Review
} from '../services/review-list.service';

interface Book {
  title: string;
  author: string;
  genreId: number;
}

interface Genre {
  genreName: string;
}

interface Comment {
  commentId: number;
  commentText: string;
}

/**
 * Review list. Route: /review/list.
 *
 * Data path:
 * ngOnInit -> loadReviews() -> ReviewService.reloadReviews()
 * Observable -> toSignal() -> reviews()
 * Reactive filters -> applyFilters() -> applyPagination()
 */
@Component({
  selector: 'app-review-list',
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    /* LoadingSpinnerComponent */
  ],
  templateUrl: './review-list.component.html',
  styleUrl: './review-list.component.scss',
})
export class ReviewListComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly reviewService = inject(ReviewService);
  private readonly apiService = inject(ApiService);

  private readonly filteredAll = signal<Review[]>([]);
  readonly filteredReviews = signal<Review[]>([]);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly totalCount = signal(0);
  readonly currentPage = signal(1);
  readonly pageSize = signal(6);

  // Triggers a new GET request when reviews are refreshed.
  private readonly refresh$ = new Subject<void>();

  // Converts the review Observable into a signal.
  readonly reviews = toSignal(
    this.refresh$.pipe(
      switchMap(() => {
        this.isLoading.set(true);
        this.errorMessage.set(null);

        return this.reviewService.reloadReviews().pipe(
          switchMap(reviews => {
            if (reviews.length === 0) {
              return of([] as Review[]);
            }

            return forkJoin(
              reviews.map(review =>
                this.loadBookDetails(review).pipe(
                  switchMap(bookReview =>
                    this.loadCommentPreview(bookReview)
                  )
                )
              )
            );
          }),

          catchError(error => {
            console.error('Failed to load reviews:', error);

            this.errorMessage.set(
              'Failed to load reviews. Please try again.'
            );

            return of([] as Review[]);
          }),
          tap(() => this.isLoading.set(false))
        );
      })
    ),
    { initialValue: [] }
  );

  readonly filtersOpen = signal(false);

  readonly searchControl = new FormControl('', {
    nonNullable: true
  });

  readonly recommendationFilter = new FormControl('all', {
    nonNullable: true
  });

  readonly ratingFilter = new FormControl('all', {
    nonNullable: true
  });

  readonly sortControl = new FormControl('-datePosted', {
    nonNullable: true
  });

  readonly recommendationOptions = [
    { value: 'all', label: 'All Reviews' },
    { value: 'true', label: 'Recommended' },
    { value: 'false', label: 'Not Recommended' }
  ];

  readonly ratingOptions = [
    { value: 'all', label: 'All Ratings' },
    { value: '5', label: '5 Stars' },
    { value: '4', label: '4 Stars' },
    { value: '3', label: '3 Stars' },
    { value: '2', label: '2 Stars' },
    { value: '1', label: '1 Star' }
  ];

  readonly sortOptions = [
    { value: '-datePosted', label: 'Date Posted (Newest)' },
    { value: 'datePosted', label: 'Date Posted (Oldest)' },
    { value: '-rating', label: 'Rating (Highest)' },
    { value: 'rating', label: 'Rating (Lowest)' }
  ];

  readonly totalPages = computed(
    () => Math.ceil(this.totalCount() / this.pageSize()) || 0
  );

  readonly startIndex = computed(
    () => (this.currentPage() - 1) * this.pageSize()
  );

  readonly endIndex = computed(
    () => Math.min(
      this.startIndex() + this.pageSize(),
      this.totalCount()
    )
  );

  // Updates the filtered list when new reviews are received.
  constructor() {
    effect(() => {
      this.reviews();
      
      untracked(() => {
        this.applyFilters(true);
      });
    });
  }
  
  ngOnInit(): void {
    this.setupFilters();
    this.loadReviews();
  }

  /**
   * Updates the list when search or filter values change.
   */
  private setupFilters(): void {
    const searchChanges$ = this.searchControl.valueChanges.pipe(
      startWith(this.searchControl.value),
      debounceTime(300),
      distinctUntilChanged()
    );

    const filterChanges$ = combineLatest([
      searchChanges$,
      this.recommendationFilter.valueChanges.pipe(
        startWith(this.recommendationFilter.value)
      ),
      this.ratingFilter.valueChanges.pipe(
        startWith(this.ratingFilter.value)
      ),
      this.sortControl.valueChanges.pipe(
        startWith(this.sortControl.value)
      )
    ]);

    filterChanges$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.applyFilters(true);
      });
  }

  /**
   * Loads reviews from Bookish.
   */
  private loadReviews(): void {
    this.refresh$.next();
  }

  /**
   * Loads book details for each review, including title and genre.
   */
  private loadBookDetails(review: Review){
    return this.apiService.get<Book>(
      `book/${review.bookId}`
    ).pipe(
      switchMap(book =>
        this.apiService.get<Genre>(
          `genres/${book.data.genreId}`
        ).pipe(
          map(genre => ({
            ...review,
            bookTitle: book.data.title,
            bookAuthor: book.data.author,
            genreName: genre.data.genreName
          })),
          catchError(() => of({
            ...review,
            bookTitle: book.data.title,
            bookAuthor: book.data.author,
            genreName: 'Unknown'
          }))
        )
      ),
      catchError(() => of({
        ...review,
        bookTitle: `Book #${review.bookId}`,
        bookAuthor: 'Unknown author',
        genreName: 'Unknown'
      }))
    );
  }

  /** Loads a short comment preview for each review. */
  private loadCommentPreview(review: Review) {
    return this.apiService.get<Comment[]>(
      `comment/review/${review.reviewId}`
    ).pipe(
      map(response => {
        const comments = Array.isArray(response.data)
          ? response.data
          : [];

        return {
          ...review,
          commentPreview: comments[0]?.commentText ?? '',
          commentCount: comments.length
        };
      }),
      catchError(() => of({
        ...review,
        commentPreview: 'Comments unavailable',
        commentCount: undefined
      }))
    );
  }

  /**
   * Client-side filtering and sorting.
   */
  private applyFilters(resetPage: boolean): void {
    let filtered = [...this.reviews()];

    const searchTerm = this.searchControl.value
      .trim()
      .toLowerCase();

    if (searchTerm) {
      filtered = filtered.filter(review =>
        (review.reviewText ?? '')
          .toLowerCase()
          .includes(searchTerm) ||
        String(review.bookId).includes(searchTerm) ||
        String(review.rating).includes(searchTerm)
      );
    }

    const recommendation = this.recommendationFilter.value;

    if (recommendation !== 'all') {
      filtered = filtered.filter(
        review =>
          review.isRecommended === (recommendation === 'true')
      );
    }

    const rating = this.ratingFilter.value;

    if (rating !== 'all') {
      filtered = filtered.filter(
        review => review.rating === Number(rating)
      );
    }

    const sortValue = this.sortControl.value;
    const sortField = sortValue.startsWith('-')
      ? sortValue.slice(1)
      : sortValue;

    const ascending = !sortValue.startsWith('-');

    filtered.sort((a, b) =>
      this.compareReviews(a, b, sortField, ascending)
    );

    this.filteredAll.set(filtered);
    this.totalCount.set(filtered.length);

    if (resetPage) {
      this.currentPage.set(1);
    }

    this.applyPagination();
  }

  /**
   * Displays the selected page.
   */
  private applyPagination(): void {
    const start = (this.currentPage() - 1) * this.pageSize();
    const end = start + this.pageSize();

    this.filteredReviews.set(
      this.filteredAll().slice(start, end)
    );
  }

  onPageChange(page: number): void {
    if (page < 1 || page > this.totalPages()) return;

    this.currentPage.set(page);
    this.applyPagination();
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
    this.applyPagination();
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.recommendationFilter.setValue('all');
    this.ratingFilter.setValue('all');
    this.sortControl.setValue('-datePosted');
  }

  refreshList(): void {
    this.loadReviews();
  }

  trackByReviewId(_index: number, review: Review): number {
    return review.reviewId;
  }

  /** Opens the filter popup. */
  openFilters(): void {
    this.filtersOpen.set(true);
  }
    
  /** Closes the filter popup. */
  closeFilters(): void {
    this.filtersOpen.set(false);
  }

  private compareReviews(
    a: Review,
    b: Review,
    sortField: string,
    ascending: boolean
  ): number {
    const comparison = this.compareBySortField(
      a, b, sortField
    );

    return ascending ? comparison : -comparison;
  }

  private compareBySortField(
    a: Review,
    b: Review,
    sortField: string
  ): number {
    switch (sortField) {
      case 'datePosted':
        return this.compareNumbers(
          new Date(a.datePosted).getTime(),
          new Date(b.datePosted).getTime()
        );

      case 'rating':
        return this.compareNumbers(a.rating, b.rating);

      default:
        return 0;
    }
  }

  private compareNumbers(
    left: number,
    right: number
  ): number {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }

  getPaginationPages(): number[] {
    const totalPages = this.totalPages();
    const currentPage = this.currentPage();
    const maxPagesToShow = 5;

    if (totalPages <= 0) {
      return [];
    }

    if (totalPages <= maxPagesToShow) {
      return Array.from(
        { length: totalPages },
        (_, i) => i + 1
      );
    }

    const half = Math.floor(maxPagesToShow / 2);
    let start = Math.max(1, currentPage - half);
    const end = Math.min(
      totalPages,
      start + maxPagesToShow - 1
    );

    if (end - start + 1 < maxPagesToShow) {
      start = Math.max(
        1,
        end - maxPagesToShow + 1
      );
    }

    return Array.from(
      { length: end - start + 1 },
      (_, i) => start + i
    );
  }

    formatReviewDate(value: string | number[] | null | undefined): Date | null {
      if (!value) return null;

      if (Array.isArray(value)) {
        const [year, month, day, hour = 0, minute = 0, second = 0] = value;
        return new Date(year, month - 1, day, hour, minute, second);
      }

      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    }
  }


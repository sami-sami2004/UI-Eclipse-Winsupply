import { Injectable, signal } from '@angular/core';

@Injectable({
    providedIn: 'root'
})
export class NotificationService {
    readonly message = signal<string | null>(null);
    
    private timeout?: ReturnType<typeof setTimeout>;
    
    /** Displays a success notification for 3 seconds. */
    show(message: string): void {
        clearTimeout(this.timeout);
        
        this.message.set(message);
        
        this.timeout = setTimeout(() => {
            this.message.set(null);
        }, 3000);
    }
}
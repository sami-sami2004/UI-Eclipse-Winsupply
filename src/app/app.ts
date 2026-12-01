/**
 * Root shell component for Bookish.
 *
 * Displays the active page through Angular routing.
 */
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
// import { Dashboard } from './features/dashboard/dashboard';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected title = 'Bookish';
}
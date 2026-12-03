import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ChatAlertasService } from './services/chat-alertas-service';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  it('should create the app', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), { provide: ChatAlertasService, useValue: {} }]
    }).compileComponents();
    
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});

import { Component } from '@angular/core';
import { ChatAlertasService } from './services/chat-alertas-service';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  constructor(private readonly chatAlertas: ChatAlertasService) {}
}

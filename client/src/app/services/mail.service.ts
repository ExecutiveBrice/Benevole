import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Email } from '../models';
import { environment } from '../../environments/environment';

interface MailSendResult {
  total: number;
  acceptes: number;
}

@Injectable({
  providedIn: 'root',
})
export class MailService {
  apiUrl = environment.url+'email';

  constructor(
    private http: HttpClient
  ) { }


  sendMail(email: Email) {
    return this.http.post<MailSendResult>(this.apiUrl + '/', email);
  }
}

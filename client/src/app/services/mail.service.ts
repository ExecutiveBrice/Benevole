import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, finalize, merge, of, shareReplay, Subject, switchMap, timer } from 'rxjs';
import { Email } from '../models';
import { environment } from '../../environments/environment';

interface MailSendResult {
  total: number;
  acceptes: number;
}

export interface QuotaMail {
  maximum: number | null;
  restants: number | null;
}

@Injectable({
  providedIn: 'root',
})
export class MailService {
  private readonly apiUrl = environment.url + 'email';
  private readonly actualisationQuota = new Subject<void>();

  readonly quota$ = merge(timer(0, 30_000), this.actualisationQuota).pipe(
    switchMap(() => this.getQuota().pipe(catchError(() => of(undefined)))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor(
    private http: HttpClient
  ) { }


  getQuota() {
    return this.http.get<QuotaMail>(this.apiUrl + '/quota');
  }

  configurerQuota(maximum: number) {
    return this.http.put<QuotaMail>(this.apiUrl + '/quota', { maximum });
  }

  sendMail(email: Email) {
    return this.http.post<MailSendResult>(this.apiUrl + '/', email).pipe(
      finalize(() => this.actualisationQuota.next()),
    );
  }
}

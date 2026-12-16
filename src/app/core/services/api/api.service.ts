import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { mergeMap } from 'rxjs/operators';
import { of, Observable, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import {catchError, retry} from 'rxjs/operators';


interface JsonLayer {
  name: string;
  active: boolean;
  uuid?: string
  row0: {
    name: string;
    key_code: number;
  }[];
  row1: {
    name: string;
    key_code: number;
  }[];
  row2: {
    name: string;
    key_code: number;
  }[];
  row3: {
    name: string;
    key_code: number;
  }[];
  left_encoder_map: {
    cw: number;
    ccw: number;
    single_press: number;
    long_press: number;
    double_press: number;
  };
  right_encoder_map: {
    cw: number;
    ccw: number;
    single_press: number;
    long_press: number;
    double_press: number;
  };
  gesture_map:	{
		up:	number,
		down:	number,
		left:	number,
		right:	number,
		near:	number,
		far:	number
	}
}

function validateJsonLayer(jsonData: any, uuid_needed: boolean): jsonData is JsonLayer {
  if (typeof jsonData !== 'object' || jsonData === null) {
    return false;
  }

  // Check name
  if (
    !jsonData.hasOwnProperty('name') ||
    typeof jsonData.name !== 'string' ||
    jsonData.name.trim() === ''
  ) {
    console.log("Not valid layer json. Name missing");
    return false;
  }
  // check active
  if ( 
    !jsonData.hasOwnProperty('active') ||
    typeof jsonData.active !== 'boolean'
  ) {
    console.log("Not valid layer json. Active missing");
    return false;
  }
  // check UUID
  if ( uuid_needed && (
    !jsonData.hasOwnProperty('uuid') ||
    typeof jsonData.uuid !== 'string' ||
    jsonData.uuid.trim() === '')
  ) {
    console.log("Not valid layer json. UUID missing");
    return false;
  }

  for (const row of ['row0', 'row1', 'row2', 'row3']) {
    if (!jsonData.hasOwnProperty(row) || !Array.isArray(jsonData[row]) || jsonData[row].length === 0) {
      console.log(`Not valid layer json. ${row} missing`);
      return false;
    }
    if (jsonData[row].length !== 4) {
      console.log(`Not valid layer json. ${row} does not have 4 elements`);
      return false;
    }
    // Key labels may be empty (the firmware accepts that), but must be strings.
    for (const key of jsonData[row]) {
      if (
        typeof key !== 'object' ||
        key === null ||
        !key.hasOwnProperty('name') ||
        !key.hasOwnProperty('key_code') ||
        typeof key.name !== 'string' ||
        typeof key.key_code !== 'number'
      ) {
        console.log(`Not valid layer json. Key on ${row} not valid`);
        return false;
      }
    }
  }

  // Check right_encoder_map

  if (
    typeof jsonData.right_encoder_map !== 'object' ||
    jsonData.right_encoder_map === null ||
    !jsonData.right_encoder_map.hasOwnProperty('cw') ||
    !jsonData.right_encoder_map.hasOwnProperty('ccw') ||
    !jsonData.right_encoder_map.hasOwnProperty('single_press') ||
    !jsonData.right_encoder_map.hasOwnProperty('long_press') ||
    !jsonData.right_encoder_map.hasOwnProperty('double_press') ||
    typeof jsonData.right_encoder_map.cw !== 'number' ||
    typeof jsonData.right_encoder_map.ccw !== 'number' ||
    typeof jsonData.right_encoder_map.single_press !== 'number' ||
    typeof jsonData.right_encoder_map.long_press !== 'number' ||
    typeof jsonData.right_encoder_map.double_press !== 'number'
  ) {
    console.log("Not valid layer json. right_encoder_map not valid");
    return false;
  }

  // Check left_encoder_map

  if (
    typeof jsonData.left_encoder_map !== 'object' ||
    jsonData.left_encoder_map === null ||
    !jsonData.left_encoder_map.hasOwnProperty('cw') ||
    !jsonData.left_encoder_map.hasOwnProperty('ccw') ||
    !jsonData.left_encoder_map.hasOwnProperty('single_press') ||
    !jsonData.left_encoder_map.hasOwnProperty('long_press') ||
    !jsonData.left_encoder_map.hasOwnProperty('double_press') ||
    typeof jsonData.left_encoder_map.cw !== 'number' ||
    typeof jsonData.left_encoder_map.ccw !== 'number' ||
    typeof jsonData.left_encoder_map.single_press !== 'number' ||
    typeof jsonData.left_encoder_map.long_press !== 'number' ||
    typeof jsonData.left_encoder_map.double_press !== 'number'
  ) {
    console.log("Not valid layer json. left_encoder_map not valid");
    return false;
  }

   // Check gesture_map
  if (
    typeof jsonData.gesture_map !== 'object' ||
    jsonData.gesture_map === null ||
    !jsonData.gesture_map.hasOwnProperty('up') ||
    !jsonData.gesture_map.hasOwnProperty('down') ||
    !jsonData.gesture_map.hasOwnProperty('left') ||
    !jsonData.gesture_map.hasOwnProperty('right') ||
    !jsonData.gesture_map.hasOwnProperty('near') ||
    !jsonData.gesture_map.hasOwnProperty('far') ||
    typeof jsonData.gesture_map.up !== 'number' ||
    typeof jsonData.gesture_map.down !== 'number' ||
    typeof jsonData.gesture_map.left !== 'number' ||
    typeof jsonData.gesture_map.right !== 'number' ||
    typeof jsonData.gesture_map.near !== 'number' ||
    typeof jsonData.gesture_map.far !== 'number'
  ) {
    console.log("Not valid layer json. gesture_map not valid");
    return false;
  }

  console.log("Valid layer json. OK");
  return true;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  public currentConfig: any;
  public ipAddress: any;

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    this.currentConfig = JSON.parse(localStorage.getItem('current_config'));
    const host = window.location.hostname;
    const onboard = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) && /^\d+(\.\d+){3}$/.test(host);
    this.ipAddress = onboard ? host : (localStorage.getItem('ipAddress') || '192.168.4.1');
  }

  updateIP(IP:string){
    this.ipAddress =  IP;
  }

  validateJsonLayer(jsonData: any, uuid_needed: boolean) {
    return validateJsonLayer(jsonData, uuid_needed);
  }
 
  saveNetwork(data): Observable<any> {    
    return this.http.post<any>(`http://${this.ipAddress}/api/connect`, JSON.stringify(data),).pipe(
      catchError(this.errorHandl)
    );
  }

  /* The firmware merges this into the settings it already has, so only the
     fields present here change. It used to send nothing but the mode, which
     meant every mode change also reset saturation, value, speed and
     brightness to zero. */
  saveLed(led): Observable<any> {
    const payload: any = {};

    /* Only the fields the caller actually set. Sending a field the user did not
       touch means overwriting whatever is on the device with a stale value. */
    if (led.id !== undefined && led.id !== null) {
      payload.mode = led.id;
    }
    if (led.brightness !== undefined && led.brightness !== null) {
      payload.brightness = led.brightness;
    }
    if (led.color) {
      payload.color = led.color;
    }

    return this.http.post<any>(`http://${this.ipAddress}/api/led`, JSON.stringify(payload)).pipe(
      catchError(this.errorHandl)
    );
  }

  getProximity(): Observable<any> {
    return this.http.get<any>(`http://${this.ipAddress}/api/proximity`).pipe(
      retry(1),
      catchError(this.errorHandl)
    );
  }

  /* Partial updates are merged by the firmware, so send only what changed. */
  saveProximity(settings): Observable<any> {
    const payload: any = {};

    if (settings.enabled !== undefined && settings.enabled !== null) {
      payload.enabled = settings.enabled;
    }
    if (settings.threshold !== undefined && settings.threshold !== null) {
      payload.threshold = settings.threshold;
    }

    return this.http.post<any>(`http://${this.ipAddress}/api/proximity`, JSON.stringify(payload)).pipe(
      catchError(this.errorHandl)
    );
  }

  getLed(): Observable<any> {
    return this.http.get<any>(`http://${this.ipAddress}/api/led`).pipe(
      retry(1),
      catchError(this.errorHandl)
    );
  }

  deleteElement(uuid: string): Observable<any> {
    const url = `http://${this.ipAddress}/api/layers?uuid=${uuid}`;
  
    console.log('Sending DELETE request to:', url);
  
    return this.http.delete<any>(url).pipe(
      //retry(1),
      //catchError((error) => {
      //  console.error('Error in deleteElement:', error);
      //  return of({ success: false, message: 'Error deleting the element.' });
      //}
      catchError(this.errorHandl)
    );
  }

  // saveCloud(data): Observable<any> {
  //   let headers = new HttpHeaders();
  //   headers = headers.set('Content-Type', 'application/json');
  //   headers = headers.set('Accept-Language', 'es');
  //   return this.http.post<any>(
  //     '/save-cloud/',
  //     JSON.stringify(data),
  //     { headers }
  //   ).pipe(
  //     retry(1),
  //     catchError(this.errorHandl)
  //   );
  // }

  // saveDevice(data): Observable<any> {
  //   let headers = new HttpHeaders();
  //   headers = headers.set('Content-Type', 'application/json');
  //   headers = headers.set('Accept-Language', 'es');
  //   return this.http.post<any>(
  //     '/save-device/',
  //     JSON.stringify(data),
  //     { headers }
  //   ).pipe(
  //     retry(1),
  //     catchError(this.errorHandl)
  //   );
  // }

  resetDevice(data): Observable<any> {
    let headers = new HttpHeaders();
    headers = headers.set('Content-Type', 'application/json');
    headers = headers.set('Accept-Language', 'es');
    return this.http.post<any>(
      '/reset/',
      JSON.stringify(data),
      { headers }
    ).pipe(
      catchError(this.errorHandl)
    );
  }


  getCurrentConfigData(force): Observable<any> {
    if (this.currentConfig && !force) {
      return of(this.currentConfig);
    } else {
      let headers = new HttpHeaders();
      headers = headers.set('Content-Type', 'application/json');
      headers = headers.set('Accept-Language', 'es');
      // TODO Delete after local tests
      return this.http.get<any>(`http://${this.ipAddress}/api/config`).pipe(
        mergeMap(result => {
          const configData = result;
          this.setConfigData(configData);
          return of(configData);
        })
        // retry(1),
        // catchError(this.errorHandl)
      );
    }
  }

  setConfigData(configData): any {
    this.currentConfig = configData;
    localStorage.setItem('current_config', JSON.stringify(this.currentConfig));
  }

  getLayersName(): Observable<any> {
    // TODO Delete after local tests
    return this.http.get<any>(`http://${this.ipAddress}/api/layers/layer_names`).pipe(
      retry(1),
      catchError(this.errorHandl)
    ); 
  }

  getLayersLayout(uuid): Observable<any> {
    let params = new HttpParams();
    
    if (uuid) {
      params = params.set('uuid', uuid);
    }

    // TODO Delete after local tests
    return this.http.get<any>(`http://${this.ipAddress}/api/layers`, {params}).pipe(
      retry(1),
      catchError(this.errorHandl)
    );
  }

  updateLayersLayout(data): Observable<any> {        
    if(validateJsonLayer(data,true))
    {
      return this.http.put<any>(`http://${this.ipAddress}/api/layers`,  JSON.stringify(data)).pipe(
      catchError(this.errorHandl)
      );
    }
    alert("Internal error: Layer json not valid")
    return throwError("Layer json not valid");
  }

  restoreDefaultSettings(): Observable<any> {        
      return this.http.put<any>(`http://${this.ipAddress}/api/layers/restore`, null).pipe(
      catchError(this.errorHandl)
      );
  }

   createLayer(data): Observable<any> {  
    if(validateJsonLayer(data,true))
    {
      return this.http.post<any>( `http://${this.ipAddress}/api/layers`, JSON.stringify(data),).pipe(
      catchError(this.errorHandl)
      );
    } 
    alert("Internal error: Layer json not valid")
    return throwError("Layer json not valid");
  }

  cleanData(): any {
    localStorage.removeItem('current_config');
    this.currentConfig = null;
  }

  getMacros(): Observable<any> {
    return this.http.get<any>(`http://${this.ipAddress}/api/macros`).pipe(
      retry(1),
      catchError(this.errorHandl)
    ); 
  }

  updateMacro(data): Observable<any> {
    return this.http.put<any>(`http://${this.ipAddress}/api/macros`,  JSON.stringify(data)).pipe(
      catchError(this.errorHandl)
    ); 
  }

  errorHandl(error) {
    let errorMessage = '';
    if (error.error instanceof ErrorEvent) {
      // Get client-side error
      errorMessage = error.error.message;
      alert(errorMessage);
    } else {
      // Get server-side error
      errorMessage = `Error Code: ${error.status}\nMessage: ${error.message}`;
      alert(errorMessage);
    }
    return throwError(errorMessage);
  }
}

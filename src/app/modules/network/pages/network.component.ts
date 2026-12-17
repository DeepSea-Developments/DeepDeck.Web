import { Component, OnInit, Inject } from '@angular/core';
import {MatDialog, MatDialogRef, MAT_DIALOG_DATA} from '@angular/material/dialog';
import { ApiService } from 'src/app/core/services/api/api.service';
import { finalize } from 'rxjs/operators';
import * as moment from 'moment';

export interface DialogData {
  id: string;
  name: string; 
}

@Component({
  selector: 'app-network',
  templateUrl: './network.component.html',
  styleUrls: ['./network.component.scss']
})

export class NetworkComponent implements OnInit {

  currentURL: string = '';
  network: any = {
    "ssid": "",
    "pass": "",
  }

  opcionesLeds = [
    {id:0, nombre:'Off', descripcion:'Turn off the key lights.'},
    {id:4, nombre:'Solid color', descripcion:'Use one color across all 16 keys.', color:true},
    {id:3, nombre:'Rainbow', descripcion:'Bands of color travel across the keys.', speed:true, saturation:true},
    {id:2, nombre:'Progressive', descripcion:'All keys cycle through the spectrum together.', speed:true, saturation:true},
    {id:12, nombre:'Breathing', descripcion:'Fade gently in and out.', speed:true, color:true},
    {id:1, nombre:'Pulsating', descripcion:'Tap a key to see two pulses of light.', speed:true, color:true},
    {id:10, nombre:'Reactive', descripcion:'Tap a key to light it up and watch it fade.', speed:true, color:true},
    {id:11, nombre:'Ripple', descripcion:'Tap a key to send a wave across the deck.', speed:true, color:true},
    {id:13, nombre:'Wave', descripcion:'A rainbow gradient sweeps diagonally across the deck.', speed:true, saturation:true},
    {id:14, nombre:'Heatmap', descripcion:'Repeated taps warm each key from blue to red. Speed controls cooling.', speed:true},
    {id:9, nombre:'Layer color', descripcion:'Mapped keys use the active layer’s color.'},
    {id:8, nombre:'Key colors', descripcion:'Set individual colors in the Keys tab.'}
  ];
  opcionSeleccionadaLed: any;
  ledBrightness = 50;
  ledColor = '#002878';
  ledSpeed = 50;
  saturation = 100;
  ledStatus = '';
  ledFailed = false;
  ledLoadFailed = false;
  private presets = new Map<number,any>();
  private pending: {id?:number, color?:string, brightness?:number, speed?:number, S?:number} = {};
  private departing = new Map<number,typeof this.pending>();
  private committing = -1;
  private saveTimer: any;
  private previewTimer: any;
  private previewDue = false;
  private commitDue = false;
  private inFlight = false;
  private destroyed = false;
  private generation = 0;
  private lastPreview = -Infinity;
  private previewBlocked = false;

  /* Proximity wake. `supported` is false if the firmware was built without it,
     in which case the controls are hidden rather than lying about being live. */
  proximity: any = { supported: false, enabled: false, threshold: 10,
                     min: 5, max: 40, noise_floor: 9, hand_near: 12 };
  private proximityTimer: any = null;

  passwordVisible: boolean = false;

  ipAddress: string = "192.168.4.1";
  isConnected: boolean;
  loading: boolean = false;

  constructor(
    public dialog: MatDialog,
    public apiService: ApiService,
    ) { 

  }
    ngOnInit(): void {
      /* Deliberately not pre-selecting a mode here. It used to default to
         opcionesLeds[0], which is "LEDs Off", and loadLed() only corrects that
         once the device answers - so saving before then, or after a failed
         load, posted mode 0 and turned the LEDs off. */
      this.getLocalIPAddress();
      this.apiService.updateIP(this.ipAddress);
      this.loadConfig();
      this.loadLed();
      this.loadProximity();
    }

    /* Read the settings off the device first. Without this the controls would
       start at the defaults above, and the first save would quietly undo a
       brightness or colour set from the on-device menu. */
    loadLed() {
      const generation = ++this.generation;
      this.apiService.getLed().subscribe(
        value => {
          if (generation !== this.generation || this.destroyed) return;
          this.ledLoadFailed = false;
          for (const item of value.effects || []) this.presets.set(item.mode, item);
          this.presets.set(value.mode, value);
          const match = this.opcionesLeds.find(item => item.id === value.mode);
          if (!match && value.mode === 5) {
            this.opcionesLeds.push({id:5,nombre:'Mapped keys',descripcion:'One color for keys with an action.',color:true});
          }
          this.showEffect(value.mode);
        },
        () => { if (generation === this.generation) this.ledLoadFailed = true; }
      );
    }

    private showEffect(id:number) {
      this.opcionSeleccionadaLed = this.opcionesLeds.find(item => item.id === id);
      const v = this.presets.get(id) || {};
      this.ledBrightness = v.brightness ?? 50;
      this.ledSpeed = Math.round((255 - (v.speed ?? 128)) * 100 / 254);
      this.saturation = v.S ?? 100;
      this.ledColor = v.color || '#002878';
    }

    selectEffect(id:number) {
      if (!this.opcionSeleccionadaLed || id === this.opcionSeleccionadaLed.id) return;
      const old = this.opcionSeleccionadaLed.id;
      // Keep an unfinished slider adjustment when the user switches modes.
      // A selection with no edits can be superseded without writing it.
      if (this.generation !== this.committing && Object.keys(this.pending).some(k => k !== 'id')) {
        this.departing.set(old, {...this.pending,id:old});
      }
      this.showEffect(id);
      this.pending = this.departing.get(id) || {id};
      this.departing.delete(id);
      this.scheduleLed();
    }

    loadConfig() {
      this.apiService.getCurrentConfigData(true)
      .subscribe(
        value => {
          this.network.InternetConnection = value.InternetConnection;
          this.network.WifiSSID = value.WifiSSID;
          this.network.WifiPassword = value.WifiPassword;
          this.network.Apn = value.Apn;
          this.network.ApnUser = value.ApnUser;
          this.network.ApnPassword = value.ApnPassword;
          this.network.FWVersion = value.FWVersion;
          this.network.Mac = value.Mac;
        }
      );
    } 

    formatDate(value) {
      const date = moment.utc(value);
      return moment(date).local().format('YYYY-MM-DD HH:mm');
    }

    saveNetwork(){
      const bytes = new TextEncoder();
      const ssid = bytes.encode(this.network.ssid).length;
      const pass = bytes.encode(this.network.pass).length;
      if (!ssid || ssid > 31 || pass < 8 || pass > 63) {
        alert("Use a network name of 1–31 bytes and a password of 8–63 bytes.");
        return;
      }
      this.apiService.saveNetwork(this.network).subscribe(
        data => {
          this.network.pass = "";
          alert("Request received. Wait for the address on the display, then open it to verify the connection.");
        }
      )
    }

    /* Each control sends only its own field. The firmware merges a partial
       payload into the settings it already holds, so brightness cannot disturb
       the mode and the mode cannot disturb the brightness. Sending all three
       together is what let a stale card selection switch the LEDs off. */
    loadProximity() {
      this.apiService.getProximity().subscribe(
        value => {
          if (value) {
            this.proximity = value;
          }
        }
      );
    }

    onProximityEnabledChange() {
      this.apiService.saveProximity({ enabled: this.proximity.enabled }).subscribe({error: () => this.loadProximity()});
    }

    /* Applies as you drag, coalesced into one request per gesture. Sends only
       the threshold, so it cannot disturb the enabled flag. */
    onProximityThresholdChange() {
      if (this.proximityTimer) {
        clearTimeout(this.proximityTimer);
      }
      this.proximityTimer = setTimeout(() => {
        this.proximityTimer = null;
        this.apiService.saveProximity({ threshold: this.proximity.threshold }).subscribe({error: () => this.loadProximity()});
      }, 200);
    }

    /* True when the threshold has been dragged down into the sensor's own noise,
       where it will start waking the screen with nothing in front of it. */
    proximityTooSensitive(): boolean {
      return this.proximity.threshold <= this.proximity.noise_floor;
    }

    saveLed() {
      if (!this.opcionSeleccionadaLed) return;
      this.pending.id = this.opcionSeleccionadaLed.id;
      this.ledFailed = false;
      this.generation++;
      this.commitDue = true;
      clearTimeout(this.saveTimer);
      this.flushLed();
    }

    onBrightnessChange() {
      this.pending.brightness = this.ledBrightness;
      this.scheduleLed();
    }

    onLedColorChange() {
      this.pending.id = this.opcionSeleccionadaLed?.id ?? 4;
      this.pending.color = this.ledColor;
      this.scheduleLed();
    }

    onAnimationChange(field: 'speed'|'S') {
      this.pending.id = this.opcionSeleccionadaLed.id;
      this.pending[field] = field === 'speed' ? 255 - Math.round(this.ledSpeed * 254 / 100) : this.saturation;
      this.scheduleLed();
    }

    private scheduleLed() {
      this.generation++;
      const id = this.pending.id ?? this.opcionSeleccionadaLed?.id;
      if (id != null) {
        this.pending.id = id;
        this.presets.set(id,{...this.presets.get(id),...this.pending});
      }
      this.ledFailed = false;
      this.ledStatus = 'Adjusting lights…';
      this.commitDue = false;
      this.previewDue = true;
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        this.commitDue = true;
        this.flushLed();
      }, this.pending.id != null ? 400 : 200);
      this.flushLed();
    }

    // One request at a time. Retain just the latest values during a slow reply.
    private flushLed() {
      if (this.inFlight || this.ledFailed) return;
      if (this.departing.size) {
        const [id,edit] = this.departing.entries().next().value;
        this.inFlight = true;
        this.apiService.saveLed(edit).pipe(finalize(() => {
          this.inFlight = false;
          this.flushLed();
        })).subscribe({
          next: () => { if (this.departing.get(id) === edit) this.departing.delete(id); },
          error: () => { this.ledFailed = true; this.ledStatus = 'Could not save the previous effect.'; }
        });
        return;
      }
      if (this.destroyed && !this.commitDue) return;
      clearTimeout(this.previewTimer);
      const preview = !this.commitDue;
      if (preview) {
        if (!this.previewDue || this.previewBlocked || this.pending.id == null) return;
        const wait = 100 - (Date.now() - this.lastPreview);
        if (wait > 0) {
          this.previewTimer = setTimeout(() => this.flushLed(), wait);
          return;
        }
        this.lastPreview = Date.now();
      }
      this.previewDue = this.commitDue = false;
      this.inFlight = true;
      const data = {...this.pending};
      if (!preview) this.committing = this.generation;
      const generation = this.generation;
      const request = preview ? this.apiService.previewLed(data) : this.apiService.saveLed(data);
      request.pipe(finalize(() => {
        this.inFlight = false;
        this.committing = -1;
        this.flushLed();
      })).subscribe({
        next: result => {
          if (preview || this.destroyed) return;
          this.previewBlocked = false;
          if (generation !== this.generation) return;
          this.ledFailed = result.lightingQueued === false;
          if (!this.ledFailed) this.pending = {};
          this.ledStatus = result.lightingQueued === false
            ? 'Saved, but the lights did not update.' : 'Saved on the deck.';
        },
        error: error => {
          if (this.destroyed) return;
          if (preview) { this.previewBlocked = true; return; }
          if (generation !== this.generation) return;
          this.ledFailed = true;
          this.ledStatus = error.status === 403
            ? 'Sign in again and retry your lighting change.' : 'Save unconfirmed. Check the connection.';
        }
      });
    }

    ngOnDestroy() {
      if (this.pending.id != null && !this.ledFailed && this.committing !== this.generation) this.saveLed();
      this.destroyed = true;
      clearTimeout(this.saveTimer);
      clearTimeout(this.previewTimer);
      clearTimeout(this.proximityTimer);
    }

    onTabHeaderFocusChanged(event: FocusEvent): void {
      event.preventDefault();
    }

    togglePasswordVisibility() {
      this.passwordVisible = !this.passwordVisible;
    }

    getLocalIPAddress() {       
      let url = window.location.href;
      let regex = /(?:http|https):\/\/([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)/;
      let match = url.match(regex);

      if (match && match.length > 1) {
        // Served from the DeepDeck itself, so the page's own host is the device.
        this.currentURL = match[1];
        console.log('getLocalIPAddress match',url)
        this.ipAddress = this.currentURL;
        localStorage.setItem('ipAddress', this.ipAddress);
        return;
      }

      /* Served from somewhere that is not the device - ng serve on localhost,
         or the GitHub Pages copy. The page's own hostname is not the DeepDeck,
         so keep whatever was last entered in the field below rather than
         overwriting it with "localhost" on every visit to this page. */
      const stored = localStorage.getItem('ipAddress');
      if (stored) {
        this.ipAddress = stored;
      }
      console.log('getLocalIPAddress: not served from a device, using', this.ipAddress);
    }

    testConnection() {

      // Store the IP address in the localStorage
      localStorage.setItem('ipAddress', this.ipAddress);
  
      this.apiService.updateIP(this.ipAddress);
  
      this.loading = true; // Set loading state to true
  
      this.apiService.getCurrentConfigData(true).subscribe(
        () => {
          // Connection successful
          this.isConnected = true;
          this.loading = false; // Set loading state to false
        },
        (error) => {
          // Connection failed
          this.isConnected = false;
          console.error(error); // Log the error for debugging purposes
          this.loading = false; // Set loading state to false
        }
      );
    }
  
}

@Component({
  selector: 'dialog-models',
  templateUrl: 'dialog-models.html',
})
export class DialogOverviewModelsDialog {

  constructor(
    public dialogRef: MatDialogRef<DialogOverviewModelsDialog>,
    @Inject(MAT_DIALOG_DATA) public data: DialogData) {}

  onNoClick(): void {
    this.dialogRef.close();
  }  

}

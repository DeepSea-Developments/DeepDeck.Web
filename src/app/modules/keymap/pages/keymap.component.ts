import { Component, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from 'src/app/core/services/api/api.service';
import { finalize, switchMap } from 'rxjs/operators';
import { ConfirmationDialogComponent } from './confirmation-dialog/confirmation-dialog.component';

interface Layer {
  name: string;
  uuid: string;
  active: boolean;
  pos: number;
}

@Component({
  selector: 'app-config',
  templateUrl: './keymap.component.html',
  styleUrls: ['./keymap.component.scss']
})
export class KeymapComponent implements OnInit {
  layerList: Layer[] = [];
  columndefs = ['pos', 'name', 'active', 'action'];
  busy = false;
  error = '';

  constructor(public dialog: MatDialog, public apiService: ApiService) {}

  ngOnInit() { this.loadLayers(); }

  loadLayers() {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.apiService.getLayersName().pipe(finalize(() => this.busy = false)).subscribe({
      next: result => this.layerList = result.data,
      error: () => this.error = 'Unable to load layers. Check the connection and reload.'
    });
  }

  lastActive(row: Layer) {
    return row.active && !this.layerList.some(other => other.uuid !== row.uuid && other.active);
  }

  openConfirmationDialog(row: Layer) {
    if (this.busy || this.error || this.lastActive(row)) return;
    this.dialog.open(ConfirmationDialogComponent, {
      width: '350px', data: {element: row}, disableClose: true
    }).afterClosed().subscribe(deleted => {
      if (deleted) this.loadLayers();
    });
  }

  toggleActive(row: Layer) {
    if (this.busy || this.error || this.lastActive(row)) return;
    this.busy = true;
    const active = !row.active;
    this.apiService.getLayersLayout(row.uuid).pipe(
      switchMap(layout => this.apiService.updateLayersLayout({...layout, uuid: row.uuid, active})),
      finalize(() => this.busy = false)
    ).subscribe({
      next: () => row.active = active,
      error: () => this.error = 'Change unconfirmed. Reload layers to check what the deck saved.'
    });
  }
}

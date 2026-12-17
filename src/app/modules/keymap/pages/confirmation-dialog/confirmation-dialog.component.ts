import { Component, Inject } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ApiService } from 'src/app/core/services/api/api.service';
import { finalize } from 'rxjs/operators';

@Component({
  selector: 'app-confirmation-dialog',
  templateUrl: './confirmation-dialog.component.html',
  styleUrls: ['./confirmation-dialog.component.scss'],
})
export class ConfirmationDialogComponent {
  element: {uuid: string, name: string};
  isLoading = false;
  error = '';

  constructor(
    public dialogRef: MatDialogRef<ConfirmationDialogComponent>,
    @Inject(MAT_DIALOG_DATA) data: any,
    private apiService: ApiService
  ) {
    this.element = data.element;
  }

  onCancelClick() {
    if (!this.isLoading) this.dialogRef.close(!!this.error);
  }

  onConfirmClick() {
    if (this.isLoading || this.error) return;
    this.isLoading = true;
    this.apiService.deleteElement(this.element.uuid)
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: () => this.dialogRef.close(true),
        error: err => this.error = err.status === 403
          ? 'Unlock editing on the deck before deleting a layer.'
          : 'Deletion unconfirmed. Close to refresh the list before trying again.'
      });
  }
}

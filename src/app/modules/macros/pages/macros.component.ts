import { Component } from '@angular/core';
import { KeyboardService } from 'src/app/core/services/keyboard/keyboard.service';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from 'src/app/core/services/api/api.service';
import { Router, ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-macros',
  templateUrl: './macros.component.html',
  styleUrls: ['./macros.component.scss']
})
export class MacrosComponent {

  constructor(
    private keyboardService: KeyboardService, 
    public dialog: MatDialog,
    public apiService: ApiService,
    private router : Router,
  ) { }

  macroKeys: number[] = [];
  pending = false;
  status = "";
  macroKeysAux: any[];

  objectKeys = Object.keys;

  keylist_macros = this.keyboardService.getKeyListMacro();
  keylist_macros_selection = this.keyboardService.getKeyListMacroSelection();

  deepdeckMacros = [];

  selectedMacroIndex: number;
  macroShortName = ""
  macroName = ""
  showMacroSection: boolean = false;
  showDeepDeckMacros: boolean = true;

  ngOnInit(): void {  
    
    this.apiService.getMacros()
      .subscribe(
        value => {
          this.deepdeckMacros = value.macros;

        }
      );

  }

  onTabHeaderFocusChanged(event: FocusEvent): void {
    event.preventDefault();
  }

  getTextFontSize(text: string): string {
    return this.keyboardService.getTextFontSize(text);
  }

  addMacro(item: any): void {
    if (this.pending || this.macroKeys.length >= 12) return;
    const code = item[2];
    if (!(Number.isInteger(code) && ((code >= 4 && code <= 164) || (code >= 224 && code <= 231)))) {
      this.status = 'Select a keyboard key or modifier.';
      return;
    }
    this.macroKeys.push(code);
    this.macroKeysAux.push([item[0], item[1]]);
    this.status = '';
  }

  removeMacro(index: number): void {
    if (!this.pending && index >= 0 && index < this.macroKeys.length) {
      this.macroKeysAux.splice(index, 1);
      this.macroKeys.splice(index, 1);
      this.status = '';
    }
  }

  move(index: number, step: number): void {
    const other = index + step;
    if (this.pending || other < 0 || other >= this.macroKeys.length) return;
    for (const list of [this.macroKeys, this.macroKeysAux]) {
      [list[index], list[other]] = [list[other], list[index]];
    }
    this.status = '';
  }

  saveMacro(): void {
    if (this.pending || !this.deepdeckMacros[this.selectedMacroIndex]) return;
    if (!this.macroName.trim() || new TextEncoder().encode(this.macroName).length > 9) {
      this.status = 'Enter a name of 1 to 9 UTF-8 bytes.';
      return;
    }
    const index = this.selectedMacroIndex;
    const draft = {...this.deepdeckMacros[index], name: this.macroName, key: [...this.macroKeys]};
    this.pending = true;
    this.status = 'Saving…';
    this.apiService.updateMacro(draft).subscribe({
      next: () => {
        this.deepdeckMacros[index] = draft;
        this.pending = false;
        this.status = 'Saved on the deck.';
      },
      error: () => {
        this.pending = false;
        this.status = 'Save failed. Your draft is still here. Check the connection and editing session.';
      }
    });
  }

  pressMacroKey(index: number): void {
    if (this.pending) return;
    const macro = this.deepdeckMacros[index];
    this.selectedMacroIndex = index;
    this.macroName = macro.name;
    this.macroShortName = 'M' + (macro.keycode - 500);
    this.showMacroSection = true;
    this.status = '';
    this.macroKeys = macro.key.slice();
    while (this.macroKeys[this.macroKeys.length - 1] === 0) this.macroKeys.pop();
    this.macroKeysAux = this.macroKeys.map(key => [
      this.keyboardService.GetKeyNameByKeyCode(key),
      this.keyboardService.GetKeyShortNameByKeyCode(key)
    ]);
  }

  pressKey(keyElement: any):void {
    this.addMacro(keyElement);
  }

  toggleDDMacros(): void {
    this.showDeepDeckMacros = !this.showDeepDeckMacros;
  }

}

import { AppComponent } from './app.component';
import { of } from 'rxjs';
describe('AppComponent', () => {
  it('initializes the real sidebar state', () => {
    const app = new AppComponent(null, {sidebarStateObservable$: of('open')} as any);
    app.ngOnInit();
    expect(app.sidebarState).toBe('open');
  });
});

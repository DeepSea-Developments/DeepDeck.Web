import { HeaderComponent } from './header.component';
import { of } from 'rxjs';
describe('HeaderComponent', () => {
  it('tracks the current route without query data', () => {
    const route: any = {events: of({}), url: '/network?view=led'};
    const header = new HeaderComponent(route, null, null, null);
    expect(header.path).toBe('/network');
  });
});

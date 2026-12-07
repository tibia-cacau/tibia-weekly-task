import { of } from 'rxjs';

import { SessionParserComponent } from '../../../../../../shared-components/session-parser/session-parser.component';
import { SessionAnalyserService } from '../../services/session-analyser.service';
import { SessionAnalyserComponent } from './session-analyser.component';

describe('SessionAnalyserComponent loot quantities', () => {
	let component: SessionAnalyserComponent;
	let service: jasmine.SpyObj<SessionAnalyserService>;
	let parser: SessionParserComponent;

	beforeEach(() => {
		service = jasmine.createSpyObj<SessionAnalyserService>(
			'SessionAnalyserService',
			['analyzeSession'],
		);
		service.analyzeSession.and.returnValue(of({
			lootedTaskItems: [{
				itemName: 'Focus Cape',
				taskId: 1,
				taskName: 'Sell to NPC',
				price: 6000,
			}],
			nonTaskItems: [{ itemName: 'Ancient Amulet', itemId: 2 }],
		}));
		component = new SessionAnalyserComponent(service);
		parser = new SessionParserComponent();
	});

	afterEach(() => component.ngOnDestroy());

	it('preserves quantities and split values for names prefixed with articles', () => {
		const session = parser.extractSessionData(`Looted Items:
  4x a focus cape
  8x an ancient amulet`);

		component.onSessionParsed(session);

		expect(component.analysisResult?.lootedTaskItems[0].itemName).toBe('Focus Cape');
		expect(component.getItemQuantity('Focus Cape')).toBe(4);
		expect(component.getItemQuantity('Ancient Amulet')).toBe(8);
		expect(component.getItemQuantityPerPerson('Focus Cape')).toBe(1);
		expect(component.getItemQuantityPerPerson('Ancient Amulet')).toBe(2);
	});

	it('combines repeated entries with and without articles regardless of case', () => {
		const session = parser.extractSessionData(`Looted Items:
  4x a focus cape
  3x Focus Cape
  1x A FOCUS CAPE`);

		component.onSessionParsed(session);

		expect(component.getItemQuantity(' Focus Cape ')).toBe(8);
		expect(component.getItemQuantityPerPerson('Focus Cape')).toBe(2);
		component.onSessionCleared();
		component.onSessionParsed(parser.extractSessionData('Looted Items:\n  2x a focus cape'));
		expect(component.getItemQuantity('Focus Cape')).toBe(2);
	});

	it('does not remove letters from item names that merely start with a or an', () => {
		const session = parser.extractSessionData(`Looted Items:
  6x ancient amulet
  5x amber staff`);

		component.onSessionParsed(session);

		expect(component.getItemQuantity('Ancient Amulet')).toBe(6);
		expect(component.getItemQuantity('Amber Staff')).toBe(5);
	});
});

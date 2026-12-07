import { Component, OnDestroy, OnInit } from '@angular/core';
import {
	SessionAnalyserResponse,
	WeeklyTask,
} from '../../models/weekly-task.model';
import {
	SessionData,
	SessionParserComponent,
} from '../../../../../../shared-components/session-parser/session-parser.component';
import { Subject, takeUntil } from 'rxjs';

import { FormControl } from '@angular/forms';
import { SessionAnalyserService } from '../../services/session-analyser.service';
import { environment } from '../../../environments/environment';

interface ItemQuantityMap {
	[itemName: string]: number;
}

/**
 * Analyzes parsed hunt sessions and enriches loot results with split values.
 */
@Component({
	selector: 'app-session-Analyser',
	templateUrl: './session-Analyser.component.html',
	styleUrls: ['./session-Analyser.component.scss'],
})
export class SessionAnalyserComponent implements OnInit, OnDestroy {
	public errorMessage: string = '';
	public analysisResult: SessionAnalyserResponse | null = null;
	public isAnalyzing: boolean = false;
	public readonly apiBaseUrl = environment.apiBaseUrl;
	public readonly splitCountControl = new FormControl<number>(4, {
		nonNullable: true,
	});

	private readonly destroy$ = new Subject<void>();
	private readonly splitCountStorageKey =
		'weekly-tasks-session-analyser-split-count';
	private lootedItemQuantities: ItemQuantityMap = {};

	constructor(
		private readonly sessionAnalyserService: SessionAnalyserService,
	) {}

	public ngOnInit(): void {
		this.loadStoredSplitCount();
		this.watchSplitCountChanges();
	}

	public ngOnDestroy(): void {
		this.destroy$.next();
		this.destroy$.complete();
	}

	public onSessionParsed(sessionData: SessionData): void {
		this.errorMessage = '';
		this.analysisResult = null;
		this.lootedItemQuantities =
			this.createLootedItemQuantityMap(sessionData);

		const hasMonsters = sessionData.killedMonsters.length > 0;
		const hasItems = sessionData.lootedItems.length > 0;

		if (!hasMonsters && !hasItems) {
			this.errorMessage =
				'Nenhum monstro ou item encontrado no texto da sessão.';
			return;
		}

		this.isAnalyzing = true;
		const monsterNames = sessionData.killedMonsters.map((km) => km.name);
		const lootedItems = sessionData.lootedItems.map((item) => item.name);

		// Uma única chamada ao backend com monstros E itens
		this.sessionAnalyserService
			.analyzeSession({ monsterNames, lootedItems })
			.subscribe({
				next: (response) => {
					this.analysisResult = response;
					this.isAnalyzing = false;
				},
				error: (err) => {
					this.errorMessage =
						'Erro ao analisar sessão. Por favor, tente novamente.';
					console.error('Analysis error:', err);
					this.isAnalyzing = false;
				},
			});
	}

	public onSessionCleared(): void {
		this.analysisResult = null;
		this.errorMessage = '';
		this.lootedItemQuantities = {};
	}

	public getDifficultyStars(difficulty: number): string {
		return '⭐'.repeat(difficulty);
	}

	public getTaskTypeIcon(taskType: string): string {
		return taskType === 'ITEM_DELIVERY' ? '📦' : '⚔️';
	}

	public getTaskTypeName(taskType: string): string {
		return taskType === 'ITEM_DELIVERY' ? 'Item Delivery' : 'Monster Kill';
	}

	public trackByTaskId(index: number, task: WeeklyTask): number {
		return task.id;
	}

	public getItemQuantity(itemName: string): number {
		const normalizedItemName = this.normalizeItemName(itemName);
		return this.lootedItemQuantities[normalizedItemName] ?? 1;
	}

	public getItemQuantityPerPerson(itemName: string): number {
		const splitCount = this.getSafeSplitCount();
		const itemQuantity = this.getItemQuantity(itemName);

		if (itemQuantity < 1) {
			return 0;
		}

		return Math.max(1, Math.floor(itemQuantity / splitCount));
	}

	public onSplitCountBlur(): void {
		const safeSplitCount = this.getSafeSplitCount();
		this.splitCountControl.setValue(safeSplitCount);
		this.storeSplitCount(safeSplitCount);
	}

	private createLootedItemQuantityMap(
		sessionData: SessionData,
	): ItemQuantityMap {
		return sessionData.lootedItems.reduce<ItemQuantityMap>(
			(quantityMap, item) => {
				const normalizedItemName = this.normalizeItemName(item.name);
				quantityMap[normalizedItemName] =
					(quantityMap[normalizedItemName] ?? 0) + item.quantity;
				return quantityMap;
			},
			{},
		);
	}

	private normalizeItemName(itemName: string): string {
		return itemName.trim().toLowerCase().replace(/^(?:a|an)\s+/, '');
	}

	private loadStoredSplitCount(): void {
		try {
			const storedSplitCount = localStorage.getItem(
				this.splitCountStorageKey,
			);

			if (!storedSplitCount) {
				return;
			}

			this.splitCountControl.setValue(Number(storedSplitCount));
			this.splitCountControl.setValue(this.getSafeSplitCount());
		} catch (error) {
			console.error(
				'Error loading split count from localStorage:',
				error,
			);
		}
	}

	private watchSplitCountChanges(): void {
		this.splitCountControl.valueChanges
			.pipe(takeUntil(this.destroy$))
			.subscribe((splitCountValue) => {
				const safeSplitCount =
					this.getSanitizedSplitCount(splitCountValue);

				if (safeSplitCount !== splitCountValue) {
					return;
				}

				this.storeSplitCount(safeSplitCount);
			});
	}

	private storeSplitCount(splitCount: number): void {
		try {
			localStorage.setItem(this.splitCountStorageKey, String(splitCount));
		} catch (error) {
			console.error('Error saving split count to localStorage:', error);
		}
	}

	private getSafeSplitCount(): number {
		return this.getSanitizedSplitCount(this.splitCountControl.value);
	}

	private getSanitizedSplitCount(splitCountValue: number | null): number {
		const numericSplitCountValue = Number(splitCountValue);

		if (
			!Number.isFinite(numericSplitCountValue) ||
			numericSplitCountValue < 1
		) {
			return 1;
		}

		return Math.floor(numericSplitCountValue);
	}
}

import type { InteractionHandler, Interactions } from '@skyra/http-framework';
import { ComponentType, type APIMessage } from 'discord-api-types/v10';
import { ensure } from '#lib/utilities/assertions';

export function getGuildId(interaction: Interactions.Any): string {
	return ensure(interaction.guild_id);
}

/**
 * Reads the value of the first text input of a modal built with action rows, as Iriss's modals are.
 */
export function getModalTextInputValue(interaction: InteractionHandler.ModalInteraction): string {
	const [row] = interaction.data.components;
	return ensure(row?.type === ComponentType.ActionRow ? row.components[0]?.value : null);
}

export function getMessage(interaction: Interactions.Any): APIMessage | null {
	return 'message' in interaction ? (interaction.message ?? null) : null;
}

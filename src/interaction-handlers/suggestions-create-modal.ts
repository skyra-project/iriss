import { cutText, isNullishOrEmpty } from '@sapphire/utilities';
import { InteractionHandler } from '@skyra/http-framework';
import { getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { MessageFlags } from 'discord-api-types/v10';
import { getModalTextInputValue } from '#lib/utilities/interactions';
import { createSuggestion, getUserData } from '#lib/utilities/suggestion-utilities';

export class Handler extends InteractionHandler {
	public run(interaction: InteractionHandler.ModalInteraction) {
		const input = getModalTextInputValue(interaction);
		if (isNullishOrEmpty(input)) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:rePostNoContent');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		return createSuggestion(interaction, getUserData(interaction.user), cutText(input, 2048));
	}
}

// Muya is the editing engine used by MarkText (MIT). The host adapter stays separate.
import { Muya, zh, InlineFormatToolbar, CodeBlockLanguageSelector } from '@muyajs/core';
Muya.use(InlineFormatToolbar);
Muya.use(CodeBlockLanguageSelector);
window.MinxiMuyaCore = { Muya, zh };

import { memo } from "react";
import { SystemEmoji } from "../../types";

type Props = {
  emojis: SystemEmoji[];
  onSelect: (emoji: SystemEmoji) => void;
};

export const EmojiPicker = memo(function EmojiPicker({ emojis, onSelect }: Props) {
  return (
    <div className="emoji-picker">
      <div className="emoji-grid">
        {emojis.map((emoji) => (
          <button
            key={emoji.key}
            type="button"
            className="emoji-button"
            title={emoji.title}
            onClick={() => onSelect(emoji)}
          >
            {emoji.symbol}
          </button>
        ))}
      </div>
    </div>
  );
});

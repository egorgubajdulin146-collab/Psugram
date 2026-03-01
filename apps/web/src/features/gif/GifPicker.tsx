import { FormEvent } from "react";
import { TenorGif } from "../../types";

type Props = {
  query: string;
  gifs: TenorGif[];
  loading: boolean;
  disabled: boolean;
  disabledReason: string | null;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
  onSelect: (gif: TenorGif) => void;
};

export function GifPicker({
  query,
  gifs,
  loading,
  disabled,
  disabledReason,
  onQueryChange,
  onSearch,
  onSelect
}: Props) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch();
  }

  return (
    <div className="gif-picker">
      {disabled ? (
        <p className="gif-note">
          GIF модуль недоступен: {disabledReason ?? "не настроен ключ Tenor на сервере"}.
        </p>
      ) : (
        <>
          <form className="gif-search-form" onSubmit={handleSubmit}>
            <input
              placeholder="Найти GIF"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              maxLength={120}
            />
            <button type="submit" disabled={loading || !query.trim()}>
              Найти
            </button>
          </form>

          <div className="gif-grid">
            {gifs.map((gif) => (
              <button
                key={gif.id}
                type="button"
                className="gif-tile"
                onClick={() => onSelect(gif)}
                title={gif.title}
              >
                <img src={gif.previewUrl} alt={gif.title} loading="lazy" />
              </button>
            ))}
          </div>

          {loading ? <p className="gif-note">Загружаем GIF...</p> : null}
          {!loading && gifs.length === 0 ? <p className="gif-note">Введите запрос для поиска.</p> : null}
        </>
      )}
    </div>
  );
}

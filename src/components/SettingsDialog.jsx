import { Dialog } from "./Dialog.jsx";
import { TileOptions } from "./TileOptions.jsx";

// Changes show at once and are remembered on this device.
export function SettingsDialog({ family, settings, onChange, onClose }) {
  return (
    <Dialog title="Cài đặt" lead="Chỉ áp dụng trên thiết bị này." onClose={onClose}>
      <TileOptions family={family} options={settings} onChange={onChange} />
      <fieldset className="choices">
        <legend>Giao diện</legend>
        <label className="check">
          <input type="checkbox" checked={settings.dark} onChange={event => onChange("dark", event.target.checked)} />Nền tối
        </label>
      </fieldset>
      <div className="dialog-actions"><button className="button" onClick={onClose}>Đóng</button></div>
    </Dialog>
  );
}

import type { WeddingSide } from "@/modules/guests/domain/wedding-side";

export function WeddingSideField({ value }: { value?: WeddingSide | null }) {
  return <label>Wedding side<select name="side" defaultValue={value ?? ""}>
    <option value="">Not specified</option>
    <option value="BRIDE">Bride&apos;s side</option>
    <option value="GROOM">Groom&apos;s side</option>
  </select></label>;
}

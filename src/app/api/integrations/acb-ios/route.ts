import { receive } from "@/lib/banking/receive";

export function POST(request: Request) {
  return receive(request, false);
}

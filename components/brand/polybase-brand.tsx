import Image from "next/image";
import Link from "next/link";

export default function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Polybase home">
      <Image
        className="brand-image"
        src="/polybase-wordmark.png"
        alt="Polybase"
        width={548}
        height={154}
        sizes="105px"
        priority
      />
    </Link>
  );
}


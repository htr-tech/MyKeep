if (!process.env.MYKEEP_KV_NAMESPACE_ID?.trim()) {
  console.error(
    "Missing MYKEEP_KV_NAMESPACE_ID. Set it to the existing MyKeepDB KV namespace ID before deploying; " +
    "otherwise Cloudflare provisions a new KV namespace and existing attachments become inaccessible.",
  );
  process.exit(1);
}

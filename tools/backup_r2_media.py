"""Create a compressed archive of private R2 media for encrypted off-site backup."""

import os
import sys
import tarfile

import boto3


def main(output_path):
    account_id = os.environ["R2_ACCOUNT_ID"]
    client = boto3.client(
        "s3", endpoint_url=f"https://{account_id}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"], region_name="auto",
    )
    bucket = os.environ["R2_BUCKET"]
    with tarfile.open(output_path, "w:gz") as archive:
        paginator = client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=bucket):
            for item in page.get("Contents", []):
                key = item["Key"]
                if key.startswith("/") or ".." in key.split("/"):
                    raise RuntimeError("Unexpected unsafe object key in the media bucket.")
                response = client.get_object(Bucket=bucket, Key=key)
                info = tarfile.TarInfo(name=key)
                info.size = item["Size"]
                info.mtime = int(item["LastModified"].timestamp())
                info.mode = 0o600
                archive.addfile(info, response["Body"])
                response["Body"].close()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python tools/backup_r2_media.py OUTPUT_TAR_GZ")
    main(sys.argv[1])

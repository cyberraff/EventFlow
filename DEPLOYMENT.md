# 🚀 EventFlow Deployment Guide

Deploy EventFlow — a full-stack event ticketing platform with Paystack payments — from development to production.

## 📋 Prerequisites

| Requirement  | Details                                                 |
| ------------ | ------------------------------------------------------- |
| Server       | Linux VPS (Ubuntu 22.04+), 2GB+ RAM, 2 vCPUs, 50GB+ SSD |
| Node.js      | 18+                                                     |
| Database     | MongoDB replica set (required for transactions)         |
| Cache/Queue  | Redis                                                   |
| Payments     | Paystack account                                        |
| Email        | Resend or Brevo account                                 |
| File storage | Cloudinary account                                      |
| Domain       | Your domain with DNS pointing to server IP              |
| SSL          | Let's Encrypt (via Certbot)                             |

---

## Phase 1: Server Preparation

SSH into your server:

```bash
# 1. Update system
sudo apt update && sudo apt upgrade -y

# 2. Install Node.js 18+
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# 3. Install Docker & Docker Compose
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
# Log out and back in for group change to take effect

# 4. Install Nginx + Certbot
sudo apt install -y nginx certbot python3-certbot-nginx

# 5. Install Git
sudo apt install -y git

# 6. Create project directory
sudo mkdir -p /var/www/eventflow
sudo chown -R $USER:$USER /var/www/eventflow
```

---

## Phase 2: Clone the Repository

```bash
cd /var/www/eventflow
git clone https://github.com/cyberraff/EventFlow.git .
cp apps/api/.env.example apps/api/.env
```

> ⚠️ `.env` is in `.gitignore` and will NOT be uploaded to GitHub. Configure it locally on your server.

---

## Phase 3: Configure Environment Variables

Edit `apps/api/.env`:

```bash
nano apps/api/.env
```

### Production `.env` template:

```env
# ============================================
# SERVER
# ============================================
NODE_ENV=production
PORT=4000
WEB_BASE_URL=https://yourdomain.com
API_BASE_URL=https://api.yourdomain.com

# ============================================
# DATABASE (MongoDB Replica Set — REQUIRED)
# ============================================
# Option A: MongoDB Atlas (recommended)
MONGODB_URI=mongodb+srv://user:password@cluster0.xxx.mongodb.net/eventflow?replicaSet=rs0

# Option B: Self-hosted
# MONGODB_URI=mongodb://user:password@localhost:27017/eventflow?replicaSet=rs0

# ============================================
# REDIS
# ============================================
REDIS_URL=redis://localhost:6379

# ============================================
# AUTH (JWT & QR) — Generate strong secrets!
# ============================================
JWT_ACCESS_SECRET=change-this-to-a-strong-random-string-min-32-chars
JWT_REFRESH_SECRET=change-this-to-a-different-strong-random-string
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_SECONDS=604800
QR_SIGNING_SECRET=change-this-to-another-strong-random-string
ARGON2_SECRET=change-this-to-an-argon2-pepper-secret

# ============================================
# PAYSTACK
# ============================================
PAYSTACK_SECRET_KEY=sk_live_your_live_secret_key
PAYSTACK_PUBLIC_KEY=pk_live_your_live_public_key
PAYSTACK_WEBHOOK_SECRET=your_webhook_secret_from_paystack_dashboard

# ============================================
# EMAIL (Resend example)
# ============================================
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_your_resend_api_key
EMAIL_FROM=noreply@yourdomain.com

# ============================================
# CLOUDINARY
# ============================================
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# ============================================
# SOCKET.IO CORS
# ============================================
SOCKET_IO_CORS_ORIGIN=https://yourdomain.com
```

Generate strong secrets:

```bash
openssl rand -hex 32
```

---

## Phase 4: Database Setup

### Option A: MongoDB Atlas (Recommended — Easiest)

1. Go to [MongoDB Atlas](https://cloud.mongodb.com)
2. Create a free cluster (M0/M2/M5 are replica sets by default)
3. Create a database user
4. Add your server IP to Network Access whitelist
5. Get connection string: `mongodb+srv://user:pass@cluster.mongodb.net/eventflow?replicaSet=rs0`
6. Set as `MONGODB_URI` in `.env`

### Option B: Self-Hosted MongoDB Replica Set

```bash
# Install MongoDB 7.0
wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org

sudo systemctl start mongod
sudo systemctl enable mongod

# Initiate replica set
mongosh --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'localhost:27017'}]})"

# Create admin user
mongosh --eval "
db = db.getSiblingDB('admin');
db.createUser({
  user: 'admin',
  pwd: 'your-secure-password',
  roles: [{role: 'root', db: 'admin'}]
});
"
```

---

## Phase 5: Redis Setup

```bash
sudo apt install -y redis-server
sudo systemctl enable redis-server
sudo systemctl start redis-server

# Optional: set password in /etc/redis/redis.conf (requirepass)
# Then update REDIS_URL: redis://default:your-password@localhost:6379
```

---

## Phase 6: Deploy the Backend (API)

### Option 1: Docker Compose (Recommended)

```bash
cd /var/www/eventflow

# Start MongoDB + Redis
docker-compose up -d mongodb redis

# Wait for replica set initialization
sleep 10

# Seed database (creates admin, organizer, attendee + sample events)
npm run seed -w apps/api

# Start API
docker-compose up -d api

# Verify health
curl http://localhost:4000/health
```

### Option 2: Manual (No Docker)

```bash
cd /var/www/eventflow

# Install dependencies
npm install

# Build shared package
npm run build -w packages/shared

# Build API
npm run build -w apps/api

# Install PM2 for process management
sudo npm install -g pm2

# Start API + BullMQ worker
pm2 start apps/api/dist/index.js --name "eventflow-api"
pm2 start apps/api/dist/worker.js --name "eventflow-worker"
pm2 save
pm2 startup
```

---

## Phase 7: Deploy the Frontend

```bash
cd /var/www/eventflow/apps/web

# Install dependencies
npm install

# Build for production
npm run build
```

This creates `apps/web/dist/` with static files.

### Serve with Nginx

```bash
sudo nano /etc/nginx/sites-available/eventflow
```

```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    # Frontend static files
    root /var/www/eventflow/apps/web/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # API proxy
    location /api {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Paystack webhook
    location /api/v1/webhooks/paystack {
        proxy_pass http://localhost:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Health check
    location /health {
        proxy_pass http://localhost:4000;
        access_log off;
    }
}
```

Enable and test:

```bash
sudo ln -s /etc/nginx/sites-available/eventflow /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## Phase 8: SSL / HTTPS

```bash
# Obtain Let's Encrypt certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Test auto-renewal
sudo certbot renew --dry-run
```

Your site is now live at `https://yourdomain.com`.

---

## Phase 9: Configure Paystack Webhook

1. Log in to [Paystack Dashboard](https://dashboard.paystack.com/)
2. Go to **Settings → Webhooks**
3. Add URL: `https://yourdomain.com/api/v1/webhooks/paystack`
4. Select events: `charge.success`, `charge.failed`, `refund.processed`, `refund.failed`
5. Copy the **Webhook Secret** → add to `.env` as `PAYSTACK_WEBHOOK_SECRET`
6. Switch from Test to Live mode when ready

> ⚠️ Your server must be publicly accessible on port 443 before registering the webhook.

---

## Phase 10: Email Provider Setup (Resend)

1. Create a [Resend](https://resend.com) account
2. Verify your domain (add DNS records as instructed)
3. Create an API key
4. Add to `.env`:
   ```env
   EMAIL_PROVIDER=resend
   RESEND_API_KEY=re_your_key
   EMAIL_FROM=noreply@yourdomain.com
   ```

Emails sent by EventFlow:

- Email verification
- Password reset
- Ticket delivery after purchase
- Refund notifications

---

## Phase 11: Cloudinary Setup (Image Uploads)

1. Create a [Cloudinary](https://cloudinary.com) account
2. Get Cloud Name, API Key, API Secret from dashboard
3. Add to `.env`:
   ```env
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```

Organizers upload event cover images via Cloudinary.

---

## Phase 12: Seed Production Data

```bash
cd /var/www/eventflow
npm run seed -w apps/api
```

This creates:

| Role      | Email                   | Password                |
| --------- | ----------------------- | ----------------------- |
| Admin     | `admin@eventflow.local` | `AdminPassword123!`     |
| Organizer | `organizer@example.com` | `OrganizerPassword123!` |
| Attendee  | `attendee@example.com`  | `AttendeePassword123!`  |

> ⚠️ **Change all default passwords after first login!**

---

## Phase 13: Process Management (PM2 — Manual Deploy Only)

```bash
cd /var/www/eventflow

# Start API + BullMQ worker
pm2 start apps/api/dist/index.js --name "eventflow-api"
pm2 start apps/api/dist/worker.js --name "eventflow-worker"
pm2 save
pm2 startup

# Monitor
pm2 status
pm2 logs eventflow-api

# Restart after changes
pm2 restart eventflow-api
```

---

## Phase 14: Firewall (UFW)

```bash
sudo ufw allow ssh
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
# Only open 27017 if you need remote MongoDB access; otherwise restrict
sudo ufw enable
```

---

## Phase 15: Post-Deployment Checklist

- [ ] `https://yourdomain.com/health` returns `{"status":"ok"}`
- [ ] Can register a new account
- [ ] Can log in with seeded credentials
- [ ] Can browse events on homepage
- [ ] Can create an event as organizer
- [ ] Can purchase a ticket (test Paystack test mode first)
- [ ] Ticket PDF with QR code generates after payment
- [ ] Check-in page works (scan QR code)
- [ ] Admin dashboard accessible
- [ ] Emails are being sent (check spam folder)
- [ ] Paystack webhook receives events
- [ ] SSL certificate is valid (lock icon in browser)
- [ ] Default passwords changed

---

## Phase 16: Going Live (Paystack Production Mode)

1. In Paystack Dashboard, switch from **Test** to **Live** mode
2. Generate live API keys (`sk_live_...`, `pk_live_...`)
3. Update `.env`:
   ```env
   PAYSTACK_SECRET_KEY=sk_live_your_live_key
   PAYSTACK_PUBLIC_KEY=pk_live_your_live_key
   ```
4. Restart the API:
   - Docker: `docker-compose restart api`
   - PM2: `pm2 restart eventflow-api`
5. Test a real transaction with a small amount

---

## 🔧 Essential Commands Reference

| Task                               | Command                          |
| ---------------------------------- | -------------------------------- |
| View API logs (PM2)                | `pm2 logs eventflow-api`         |
| Restart API after `.env` changes   | `pm2 restart eventflow-api`      |
| Re-seed database                   | `npm run seed -w apps/api`       |
| Reset database (⚠️ drops all data) | `npm run seed:reset -w apps/api` |
| Check Nginx status                 | `sudo systemctl status nginx`    |
| Renew SSL certificate              | `sudo certbot renew`             |
| Check disk space                   | `df -h`                          |
| Docker: restart all services       | `docker-compose restart`         |
| Docker: view logs                  | `docker-compose logs -f api`     |

---

## 🔐 Security Notes

- **Never commit `.env` to GitHub** — it contains secrets and is already in `.gitignore`
- Change all default passwords after first login
- Use strong, randomly generated JWT secrets (`openssl rand -hex 32`)
- Keep Paystack test keys separate from live keys
- Restrict MongoDB port (27017) to localhost unless remote access is needed
- Enable automatic security updates on your server

---

## 🆘 Troubleshooting

| Issue                    | Solution                                                          |
| ------------------------ | ----------------------------------------------------------------- |
| API won't start          | Check `MONGODB_URI` — replica set required for transactions       |
| White screen on frontend | Ensure Nginx is serving `dist/` and API is reachable on port 4000 |
| Paystack webhook fails   | Verify webhook URL is publicly accessible on HTTPS                |
| Emails not arriving      | Check spam folder; verify Resend domain and API key               |
| Images not uploading     | Verify Cloudinary credentials in `.env`                           |
| SSL certificate error    | Run `sudo certbot --nginx -d yourdomain.com`                      |

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

**EventFlow** — Built for the Nigerian market, engineered for transactional integrity.
